"""Performance metrics aggregation, percentiles, histograms, and invocation history queries."""

import json
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import InvocationLog, SimulationRun


def compute_percentile(sorted_values: List[float], pct: float) -> float:
    """Linearly interpolated percentile over a pre-sorted list."""
    if not sorted_values:
        return 0.0
    if len(sorted_values) == 1:
        return round(sorted_values[0], 2)
    k = (len(sorted_values) - 1) * (pct / 100.0)
    f = int(k)
    c = min(f + 1, len(sorted_values) - 1)
    if f == c:
        return round(sorted_values[f], 2)
    val = sorted_values[f] + (sorted_values[c] - sorted_values[f]) * (k - f)
    return round(val, 2)


def build_latency_histogram(durations: List[float]) -> List[Dict[str, Any]]:
    """Group invocation durations into readable latency buckets."""
    buckets = [
        ("0-50ms", 0, 50),
        ("50-100ms", 50, 100),
        ("100-200ms", 100, 200),
        ("200-350ms", 200, 350),
        ("350-500ms", 350, 500),
        ("500ms+", 500, float("inf")),
    ]
    counts = {label: 0 for label, _, _ in buckets}
    for d in durations:
        for label, low, high in buckets:
            if low <= d < high:
                counts[label] += 1
                break
    return [{"bucket": label, "count": counts[label]} for label, _, _ in buckets]


def get_latest_simulation(db: Session) -> Optional[SimulationRun]:
    return (
        db.query(SimulationRun)
        .order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc())
        .first()
    )


def get_performance_summary(db: Session, simulation_id: Optional[int] = None) -> Dict[str, Any]:
    sim = (
        db.query(SimulationRun).filter(SimulationRun.id == simulation_id).first()
        if simulation_id is not None
        else get_latest_simulation(db)
    )
    if not sim:
        return {
            "simulation_id": None,
            "simulation_name": "No Simulation Data",
            "total_invocations": 0,
            "successful_executions": 0,
            "failed_executions": 0,
            "throttled_requests": 0,
            "error_percentage": 0.0,
            "throttle_percentage": 0.0,
            "avg_latency_ms": 0.0,
            "p50_latency_ms": 0.0,
            "p90_latency_ms": 0.0,
            "p95_latency_ms": 0.0,
            "p99_latency_ms": 0.0,
            "throughput_rps": 0.0,
            "avg_memory_utilization_pct": 0.0,
            "peak_concurrent_executions": 0,
            "estimated_cost_usd": 0.0,
            "time_series": [],
            "latency_histogram": build_latency_histogram([]),
        }

    invocations = (
        db.query(InvocationLog.duration_ms)
        .filter(InvocationLog.simulation_id == sim.id, InvocationLog.status != "throttled")
        .all()
    )
    durations = [row[0] for row in invocations]
    time_series = json.loads(sim.time_series_json or "[]")

    total = max(sim.total_invocations, 0)
    err_pct = round((sim.failed_executions / total) * 100.0, 2) if total > 0 else 0.0
    thr_pct = round((sim.throttled_requests / total) * 100.0, 2) if total > 0 else 0.0

    return {
        "simulation_id": sim.id,
        "simulation_name": sim.name,
        "total_invocations": sim.total_invocations,
        "successful_executions": sim.successful_executions,
        "failed_executions": sim.failed_executions,
        "throttled_requests": sim.throttled_requests,
        "error_percentage": err_pct,
        "throttle_percentage": thr_pct,
        "avg_latency_ms": round(sim.avg_duration_ms, 2),
        "p50_latency_ms": round(sim.p50_latency_ms, 2),
        "p90_latency_ms": round(sim.p90_latency_ms, 2),
        "p95_latency_ms": round(sim.p95_latency_ms, 2),
        "p99_latency_ms": round(sim.p99_latency_ms, 2),
        "throughput_rps": round(sim.throughput_rps, 2),
        "avg_memory_utilization_pct": round(sim.avg_memory_utilization_pct, 2),
        "peak_concurrent_executions": sim.peak_concurrent_executions,
        "estimated_cost_usd": round(sim.estimated_cost_usd, 6),
        "time_series": time_series,
        "latency_histogram": build_latency_histogram(durations),
    }


def query_invocations(
    db: Session,
    simulation_id: Optional[int] = None,
    status: Optional[str] = None,
    traffic_pattern: Optional[str] = None,
    min_duration_ms: Optional[float] = None,
    cold_start_only: bool = False,
    limit: int = 100,
    offset: int = 0,
) -> Dict[str, Any]:
    target_sim_id = simulation_id
    if target_sim_id is None:
        latest = get_latest_simulation(db)
        target_sim_id = latest.id if latest else None

    if target_sim_id is None:
        return {"total": 0, "items": []}

    query = db.query(InvocationLog).filter(InvocationLog.simulation_id == target_sim_id)
    if status and status != "all":
        query = query.filter(InvocationLog.status == status)
    if traffic_pattern and traffic_pattern != "all":
        query = query.filter(InvocationLog.traffic_pattern == traffic_pattern)
    if min_duration_ms is not None:
        query = query.filter(InvocationLog.duration_ms >= min_duration_ms)
    if cold_start_only:
        query = query.filter(InvocationLog.cold_start.is_(True))

    total = query.count()
    items = (
        query.order_by(InvocationLog.request_index.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {"total": total, "items": items}
