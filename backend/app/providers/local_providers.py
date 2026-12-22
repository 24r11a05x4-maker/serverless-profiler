"""Local implementations of provider interfaces backed by simulation engines, HTTP telemetry, and SQLite."""

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from .interfaces import (
    ExperimentStorageProvider,
    IAMAccessProvider,
    MetricsDataProvider,
    NotificationProvider,
    QueueProvider,
    RequestTelemetryProvider,
    WorkloadDataProvider,
)


class LocalWorkloadDataProvider(WorkloadDataProvider):
    def execute_workload(self, db: Session, config: Dict[str, Any]) -> Dict[str, Any]:
        from app.profiler.simulator import run_simulation_sync

        return run_simulation_sync(db, config)


class LocalMetricsDataProvider(MetricsDataProvider):
    def get_summary(
        self,
        db: Session,
        simulation_id: Optional[int] = None,
        source: str = "simulated_workload",
    ) -> Dict[str, Any]:
        if source == "real_user_traffic":
            from app.monitoring.analytics import get_monitoring_summary

            return get_monitoring_summary(db, include_admin=False)

        from app.profiler.metrics_service import get_performance_summary

        return get_performance_summary(db, simulation_id=simulation_id)


class LocalQueueProvider(QueueProvider):
    def simulate_queue(self, db: Session, config: Dict[str, Any]) -> Dict[str, Any]:
        from app.profiler.queue_service import run_queue_simulation

        return run_queue_simulation(db, config)


class LocalExperimentStorageProvider(ExperimentStorageProvider):
    def list_experiments(self, db: Session) -> List[Any]:
        from app.profiler.experiment_service import list_experiments

        return list_experiments(db)

    def save_experiment(self, db: Session, payload: Dict[str, Any]) -> Any:
        from app.profiler.experiment_service import create_experiment

        return create_experiment(db, payload)


class LocalNotificationProvider(NotificationProvider):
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
        from app.services.alert_service import create_alert

        return create_alert(
            db=db,
            title=title,
            message=message,
            category=category,
            severity=severity,
            metric_name=metric_name,
            metric_value=metric_value,
            threshold_value=threshold_value,
        )


class LocalRequestTelemetryProvider(RequestTelemetryProvider):
    def get_request_summary(self, db: Session) -> Dict[str, Any]:
        from app.monitoring.analytics import get_monitoring_summary

        return get_monitoring_summary(db, include_admin=False)

    def get_workload_profile(self, db: Session) -> Dict[str, Any]:
        from app.monitoring.analytics import derive_workload_profile

        return derive_workload_profile(db)


class LocalIAMAccessProvider(IAMAccessProvider):
    def is_admin(self, role: Optional[str]) -> bool:
        return role == "admin"


@dataclass(frozen=True)
class ProviderRegistry:
    mode: str
    workload: WorkloadDataProvider
    metrics: MetricsDataProvider
    queue: QueueProvider
    experiments: ExperimentStorageProvider
    notifications: NotificationProvider
    telemetry: RequestTelemetryProvider
    iam: IAMAccessProvider


def get_provider_registry(mode: str = "local") -> ProviderRegistry:
    """Return active provider implementations ('local' or 'aws')."""
    normalized_mode = (mode or "local").lower()
    local_registry = ProviderRegistry(
        mode="local",
        workload=LocalWorkloadDataProvider(),
        metrics=LocalMetricsDataProvider(),
        queue=LocalQueueProvider(),
        experiments=LocalExperimentStorageProvider(),
        notifications=LocalNotificationProvider(),
        telemetry=LocalRequestTelemetryProvider(),
        iam=LocalIAMAccessProvider(),
    )

    if normalized_mode == "local":
        return local_registry

    if normalized_mode == "aws":
        from app.core.config import get_env_settings

        from .aws_providers import (
            AWSExperimentStorageProvider,
            AWSIAMAccessProvider,
            AWSMetricsDataProvider,
            AWSNotificationProvider,
            AWSQueueProvider,
            AWSRequestTelemetryProvider,
            AWSWorkloadDataProvider,
        )

        settings = get_env_settings()
        return ProviderRegistry(
            mode="aws",
            workload=AWSWorkloadDataProvider(settings, local_registry.workload),
            metrics=AWSMetricsDataProvider(settings, local_registry.metrics),
            queue=AWSQueueProvider(settings, local_registry.queue),
            experiments=AWSExperimentStorageProvider(settings, local_registry.experiments),
            notifications=AWSNotificationProvider(settings, local_registry.notifications),
            telemetry=AWSRequestTelemetryProvider(settings, local_registry.telemetry),
            iam=AWSIAMAccessProvider(settings, local_registry.iam),
        )

    raise ValueError(f"Unsupported provider mode '{mode}'. Use 'local' or 'aws'.")
