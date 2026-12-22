"""Simulated alerts and activity logs service."""

from typing import List, Optional

from sqlalchemy.orm import Session

from app.models import AlertLog, SimulationRun
from app.services.settings_service import get_or_create_settings


def create_alert(
    db: Session,
    title: str,
    message: str,
    category: str,
    severity: str,
    metric_name: Optional[str] = None,
    metric_value: Optional[float] = None,
    threshold_value: Optional[float] = None,
    source: str = "local-profiler",
) -> AlertLog:
    alert = AlertLog(
        title=title,
        message=message,
        category=category,
        severity=severity,
        metric_name=metric_name,
        metric_value=metric_value,
        threshold_value=threshold_value,
        source=source,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert


def evaluate_simulation_alerts(db: Session, sim: SimulationRun) -> List[AlertLog]:
    """Evaluate a simulation run against configured thresholds and persist triggered alerts."""
    settings = get_or_create_settings(db)
    created: List[AlertLog] = []

    if sim.total_invocations <= 0:
        return created

    error_rate_pct = (sim.failed_executions / sim.total_invocations) * 100.0
    throttle_rate_pct = (sim.throttled_requests / sim.total_invocations) * 100.0

    if sim.p95_latency_ms > settings.latency_p95_threshold_ms:
        sev = "critical" if sim.p95_latency_ms > settings.latency_p95_threshold_ms * 1.4 else "warning"
        created.append(
            create_alert(
                db,
                title=f"High P95 Latency on '{sim.name}'",
                message=(
                    f"P95 latency reached {sim.p95_latency_ms:.1f} ms, exceeding threshold "
                    f"of {settings.latency_p95_threshold_ms:.1f} ms."
                ),
                category="latency",
                severity=sev,
                metric_name="p95_latency_ms",
                metric_value=round(sim.p95_latency_ms, 2),
                threshold_value=settings.latency_p95_threshold_ms,
                source=f"simulation:{sim.id}",
            )
        )

    if error_rate_pct > settings.error_rate_threshold_pct:
        sev = "critical" if error_rate_pct > settings.error_rate_threshold_pct * 2 else "warning"
        created.append(
            create_alert(
                db,
                title=f"Elevated Error Rate on '{sim.name}'",
                message=(
                    f"Execution failure rate hit {error_rate_pct:.2f}% "
                    f"({sim.failed_executions} failed invocations), above {settings.error_rate_threshold_pct:.1f}%."
                ),
                category="error_rate",
                severity=sev,
                metric_name="error_rate_pct",
                metric_value=round(error_rate_pct, 2),
                threshold_value=settings.error_rate_threshold_pct,
                source=f"simulation:{sim.id}",
            )
        )

    if throttle_rate_pct > settings.throttle_rate_threshold_pct:
        sev = "critical" if throttle_rate_pct > settings.throttle_rate_threshold_pct * 2.5 else "warning"
        created.append(
            create_alert(
                db,
                title=f"Concurrency Throttling Detected on '{sim.name}'",
                message=(
                    f"{sim.throttled_requests} requests ({throttle_rate_pct:.2f}%) were throttled "
                    f"at concurrency limit {sim.concurrency_limit}."
                ),
                category="throttling",
                severity=sev,
                metric_name="throttle_rate_pct",
                metric_value=round(throttle_rate_pct, 2),
                threshold_value=settings.throttle_rate_threshold_pct,
                source=f"simulation:{sim.id}",
            )
        )

    if sim.avg_memory_utilization_pct > settings.memory_utilization_threshold_pct:
        created.append(
            create_alert(
                db,
                title=f"High Memory Utilization on '{sim.name}'",
                message=(
                    f"Average memory utilization reached {sim.avg_memory_utilization_pct:.1f}% "
                    f"of {sim.memory_mb} MB allocated."
                ),
                category="memory",
                severity="warning",
                metric_name="avg_memory_utilization_pct",
                metric_value=round(sim.avg_memory_utilization_pct, 2),
                threshold_value=settings.memory_utilization_threshold_pct,
                source=f"simulation:{sim.id}",
            )
        )

    if not created:
        created.append(
            create_alert(
                db,
                title=f"Simulation '{sim.name}' Completed Within Thresholds",
                message=(
                    f"Processed {sim.total_invocations} invocations with P95 {sim.p95_latency_ms:.1f} ms "
                    f"and {error_rate_pct:.2f}% error rate."
                ),
                category="system",
                severity="info",
                metric_name="p95_latency_ms",
                metric_value=round(sim.p95_latency_ms, 2),
                threshold_value=settings.latency_p95_threshold_ms,
                source=f"simulation:{sim.id}",
            )
        )

    return created


def evaluate_queue_alert(db: Session, run_name: str, max_backlog: int) -> Optional[AlertLog]:
    settings = get_or_create_settings(db)
    if max_backlog > settings.queue_backlog_threshold:
        sev = "critical" if max_backlog > settings.queue_backlog_threshold * 2 else "warning"
        return create_alert(
            db,
            title=f"Queue Backlog Threshold Exceeded in '{run_name}'",
            message=(
                f"Peak queue backlog reached {max_backlog} messages, exceeding threshold "
                f"of {settings.queue_backlog_threshold}."
            ),
            category="queue_backlog",
            severity=sev,
            metric_name="max_queue_backlog",
            metric_value=float(max_backlog),
            threshold_value=float(settings.queue_backlog_threshold),
            source="queue-simulator",
        )
    return None


def list_alerts(
    db: Session,
    severity: Optional[str] = None,
    category: Optional[str] = None,
    limit: int = 100,
) -> List[AlertLog]:
    query = db.query(AlertLog)
    if severity and severity != "all":
        query = query.filter(AlertLog.severity == severity)
    if category and category != "all":
        query = query.filter(AlertLog.category == category)
    return query.order_by(AlertLog.created_at.desc(), AlertLog.id.desc()).limit(limit).all()


def acknowledge_alert(db: Session, alert_id: int) -> Optional[AlertLog]:
    alert = db.query(AlertLog).filter(AlertLog.id == alert_id).first()
    if not alert:
        return None
    alert.acknowledged = True
    db.commit()
    db.refresh(alert)
    return alert


def clear_acknowledged_alerts(db: Session) -> int:
    count = db.query(AlertLog).filter(AlertLog.acknowledged.is_(True)).delete()
    db.commit()
    return count
