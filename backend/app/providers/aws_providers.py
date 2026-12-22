"""AWS provider implementations for Phase 3 cloud integration.

These providers wrap the 7 abstract interfaces in ``interfaces.py`` using ``boto3``.
Key design choices:
- Lazy ``boto3`` import so ``PROVIDER_MODE=local`` and tests work without AWS packages or keys.
- Hybrid fallback: when a specific resource (e.g., SQS URL, DynamoDB table, SNS topic ARN,
  Lambda function name) is not configured yet—or if ``AWS_FALLBACK_TO_LOCAL=true``—the provider
  cleanly falls back to its local SQLite/simulation counterpart so you can integrate one AWS
  service at a time.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.config import Settings, get_env_settings

from .interfaces import (
    ExperimentStorageProvider,
    IAMAccessProvider,
    MetricsDataProvider,
    NotificationProvider,
    QueueProvider,
    RequestTelemetryProvider,
    WorkloadDataProvider,
)

logger = logging.getLogger(__name__)


def _get_boto3_client(service_name: str, region_name: str):
    """Lazily import boto3 and create a service client."""
    import boto3

    return boto3.client(service_name, region_name=region_name)


def check_aws_connection(settings: Optional[Settings] = None) -> Dict[str, Any]:
    """Verify AWS credentials via STS GetCallerIdentity without raising on failure."""
    cfg = settings or get_env_settings()
    if cfg.provider_mode.lower() != "aws":
        return {
            "connected": False,
            "mode": cfg.provider_mode,
            "region": cfg.aws_region,
            "reason": "PROVIDER_MODE is not set to 'aws'.",
        }

    try:
        sts = _get_boto3_client("sts", cfg.aws_region)
        identity = sts.get_caller_identity()
        return {
            "connected": True,
            "mode": "aws",
            "region": cfg.aws_region,
            "account_id": identity.get("Account"),
            "arn": identity.get("Arn"),
        }
    except ImportError:
        return {
            "connected": False,
            "mode": "aws",
            "region": cfg.aws_region,
            "reason": "boto3 is not installed. Run: pip install boto3",
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "connected": False,
            "mode": "aws",
            "region": cfg.aws_region,
            "reason": str(exc),
        }


class AWSWorkloadDataProvider(WorkloadDataProvider):
    """Executes workload simulations on AWS Lambda (falls back to local simulator)."""

    def __init__(self, settings: Settings, fallback: WorkloadDataProvider):
        self._settings = settings
        self._fallback = fallback

    def execute_workload(self, db: Session, config: Dict[str, Any]) -> Dict[str, Any]:
        fn_name = self._settings.aws_lambda_function_name
        if not fn_name:
            return self._fallback.execute_workload(db, config)

        try:
            client = _get_boto3_client("lambda", self._settings.aws_region)
            response = client.invoke(
                FunctionName=fn_name,
                InvocationType="RequestResponse",
                Payload=json.dumps(config).encode("utf-8"),
            )
            raw_payload = response["Payload"].read().decode("utf-8")
            result = json.loads(raw_payload) if raw_payload else {}
            if response.get("FunctionError"):
                raise RuntimeError(f"Lambda function error: {result}")
            return result
        except Exception as exc:  # noqa: BLE001
            if self._settings.aws_fallback_to_local:
                logger.warning("AWS Lambda invoke failed (%s); falling back to local.", exc)
                return self._fallback.execute_workload(db, config)
            raise


class AWSMetricsDataProvider(MetricsDataProvider):
    """Reads metrics locally and optionally publishes summary snapshots to CloudWatch."""

    def __init__(self, settings: Settings, fallback: MetricsDataProvider):
        self._settings = settings
        self._fallback = fallback

    def get_summary(
        self,
        db: Session,
        simulation_id: Optional[int] = None,
        source: str = "simulated_workload",
    ) -> Dict[str, Any]:
        summary = self._fallback.get_summary(db, simulation_id=simulation_id, source=source)

        namespace = self._settings.aws_cloudwatch_namespace
        if not namespace:
            return summary

        try:
            cw = _get_boto3_client("cloudwatch", self._settings.aws_region)
            metric_specs = (
                ("avg_latency_ms", "Milliseconds"),
                ("p95_latency_ms", "Milliseconds"),
                ("p99_latency_ms", "Milliseconds"),
                ("error_rate_pct", "Percent"),
                ("total_requests", "Count"),
                ("cold_start_rate_pct", "Percent"),
                ("estimated_cost_usd", "None"),
            )
            now = datetime.now(timezone.utc)
            metric_data = []
            for key, unit in metric_specs:
                value = summary.get(key)
                if isinstance(value, (int, float)):
                    metric_data.append(
                        {
                            "MetricName": key,
                            "Value": float(value),
                            "Unit": unit,
                            "Dimensions": [{"Name": "Source", "Value": source}],
                            "Timestamp": now,
                        }
                    )
            if metric_data:
                cw.put_metric_data(Namespace=namespace, MetricData=metric_data)
        except Exception as exc:  # noqa: BLE001
            if not self._settings.aws_fallback_to_local:
                raise
            logger.warning("CloudWatch publish failed (%s); returning local summary.", exc)

        return summary


class AWSQueueProvider(QueueProvider):
    """Publishes queue simulation summaries to Amazon SQS when configured."""

    def __init__(self, settings: Settings, fallback: QueueProvider):
        self._settings = settings
        self._fallback = fallback

    def simulate_queue(self, db: Session, config: Dict[str, Any]) -> Dict[str, Any]:
        result = self._fallback.simulate_queue(db, config)
        queue_url = self._settings.aws_sqs_queue_url
        if not queue_url:
            return result

        try:
            sqs = _get_boto3_client("sqs", self._settings.aws_region)
            sqs.send_message(
                QueueUrl=queue_url,
                MessageBody=json.dumps(
                    {
                        "source": "serverless-profiler",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "config": config,
                        "summary": result if isinstance(result, dict) else str(result),
                    },
                    default=str,
                ),
            )
        except Exception as exc:  # noqa: BLE001
            if not self._settings.aws_fallback_to_local:
                raise
            logger.warning("SQS send_message failed (%s); continuing with local result.", exc)

        return result


class AWSExperimentStorageProvider(ExperimentStorageProvider):
    """Mirrors profiling experiments to Amazon DynamoDB when a table is configured."""

    def __init__(self, settings: Settings, fallback: ExperimentStorageProvider):
        self._settings = settings
        self._fallback = fallback

    def list_experiments(self, db: Session) -> List[Any]:
        return self._fallback.list_experiments(db)

    def save_experiment(self, db: Session, payload: Dict[str, Any]) -> Any:
        saved = self._fallback.save_experiment(db, payload)
        table_name = self._settings.aws_dynamodb_experiments_table
        if not table_name:
            return saved

        try:
            import boto3

            dynamodb = boto3.resource("dynamodb", region_name=self._settings.aws_region)
            table = dynamodb.Table(table_name)
            item_id = getattr(saved, "id", None) or payload.get("id") or datetime.now(timezone.utc).isoformat()
            table.put_item(
                Item={
                    "id": str(item_id),
                    "name": str(getattr(saved, "name", payload.get("name", "experiment"))),
                    "created_at": datetime.now(timezone.utc).isoformat(),
                    "payload_json": json.dumps(payload, default=str),
                }
            )
        except Exception as exc:  # noqa: BLE001
            if not self._settings.aws_fallback_to_local:
                raise
            logger.warning("DynamoDB put_item failed (%s); experiment kept in SQLite.", exc)

        return saved


class AWSNotificationProvider(NotificationProvider):
    """Emits alerts locally and forwards them to Amazon SNS when a topic ARN is set."""

    def __init__(self, settings: Settings, fallback: NotificationProvider):
        self._settings = settings
        self._fallback = fallback

    def emit_alert(
        self,
        db: Session,
        title: str,
        message: str,
        category: str,
        severity: str,
        metric_name: Optional[str] = None,
        metric_value: Optional[float] = None,
        threshold_value: Optional[float] = None,
    ) -> Any:
        alert = self._fallback.emit_alert(
            db=db,
            title=title,
            message=message,
            category=category,
            severity=severity,
            metric_name=metric_name,
            metric_value=metric_value,
            threshold_value=threshold_value,
        )

        topic_arn = self._settings.aws_sns_alert_topic_arn
        if not topic_arn:
            return alert

        try:
            sns = _get_boto3_client("sns", self._settings.aws_region)
            sns.publish(
                TopicArn=topic_arn,
                Subject=f"[{severity.upper()}] {title}"[:100],
                Message=json.dumps(
                    {
                        "title": title,
                        "message": message,
                        "category": category,
                        "severity": severity,
                        "metric_name": metric_name,
                        "metric_value": metric_value,
                        "threshold_value": threshold_value,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    },
                    default=str,
                ),
            )
        except Exception as exc:  # noqa: BLE001
            if not self._settings.aws_fallback_to_local:
                raise
            logger.warning("SNS publish failed (%s); alert saved locally only.", exc)

        return alert


class AWSRequestTelemetryProvider(RequestTelemetryProvider):
    """Provides real-user request telemetry (local SQLite now; CloudWatch Logs export next)."""

    def __init__(self, settings: Settings, fallback: RequestTelemetryProvider):
        self._settings = settings
        self._fallback = fallback

    def get_request_summary(self, db: Session) -> Dict[str, Any]:
        return self._fallback.get_request_summary(db)

    def get_workload_profile(self, db: Session) -> Dict[str, Any]:
        return self._fallback.get_workload_profile(db)


class AWSIAMAccessProvider(IAMAccessProvider):
    """RBAC gate compatible with future AWS IAM / Cognito group mapping."""

    def __init__(self, settings: Settings, fallback: IAMAccessProvider):
        self._settings = settings
        self._fallback = fallback

    def is_admin(self, role: Optional[str]) -> bool:
        return self._fallback.is_admin(role)
