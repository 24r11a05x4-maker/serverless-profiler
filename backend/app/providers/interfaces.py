"""Abstract service provider interfaces enabling future AWS integration without rewriting core logic.

Phase 3 AWS Compatibility Targets:
- WorkloadDataProvider -> AWS Lambda
- MetricsDataProvider -> Amazon CloudWatch
- QueueProvider -> Amazon SQS
- ExperimentStorageProvider -> Amazon DynamoDB
- NotificationProvider -> Amazon SNS & Amazon EventBridge
- RequestTelemetryProvider -> API Gateway / CloudWatch Logs / X-Ray
- IAMAccessProvider -> AWS IAM
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session


class WorkloadDataProvider(ABC):
    """Source of workload simulation and execution data (Future: AWS Lambda)."""

    @abstractmethod
    def execute_workload(self, db: Session, config: Dict[str, Any]) -> Dict[str, Any]:
        raise NotImplementedError


class MetricsDataProvider(ABC):
    """Source of aggregated telemetry and percentile metrics (Future: Amazon CloudWatch)."""

    @abstractmethod
    def get_summary(
        self,
        db: Session,
        simulation_id: Optional[int] = None,
        source: str = "simulated_workload",
    ) -> Dict[str, Any]:
        raise NotImplementedError


class QueueProvider(ABC):
    """Source of queue ingestion, batching, and backlog telemetry (Future: Amazon SQS)."""

    @abstractmethod
    def simulate_queue(self, db: Session, config: Dict[str, Any]) -> Dict[str, Any]:
        raise NotImplementedError


class ExperimentStorageProvider(ABC):
    """Persistence layer for profiling experiments (Future: Amazon DynamoDB)."""

    @abstractmethod
    def list_experiments(self, db: Session) -> List[Any]:
        raise NotImplementedError

    @abstractmethod
    def save_experiment(self, db: Session, payload: Dict[str, Any]) -> Any:
        raise NotImplementedError


class NotificationProvider(ABC):
    """Alerting and event stream destination (Future: Amazon SNS / Amazon EventBridge)."""

    @abstractmethod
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
        raise NotImplementedError


class RequestTelemetryProvider(ABC):
    """Real user HTTP request telemetry provider (local API response ms vs future AWS Lambda duration)."""

    @abstractmethod
    def get_request_summary(self, db: Session) -> Dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    def get_workload_profile(self, db: Session) -> Dict[str, Any]:
        raise NotImplementedError


class IAMAccessProvider(ABC):
    """Authorization policy provider (Local RBAC now; future: AWS IAM)."""

    @abstractmethod
    def is_admin(self, role: Optional[str]) -> bool:
        raise NotImplementedError
