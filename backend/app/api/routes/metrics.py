"""Performance monitoring endpoints supporting both Simulated Workload and Real User Traffic sources."""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.monitoring.analytics import (
    get_latency_series,
    get_monitoring_summary,
    query_monitoring_requests,
)
from app.profiler.cost_service import compute_cost_breakdown
from app.profiler.metrics_service import build_latency_histogram, get_performance_summary, query_invocations
from app.schemas import PerformanceSummaryResponse
from app.services.settings_service import get_or_create_settings

router = APIRouter(prefix="/api/metrics", tags=["Metrics"])


@router.get("/summary", response_model=PerformanceSummaryResponse)
def metrics_summary(
    simulation_id: Optional[int] = None,
    source: str = Query(default="simulated_workload"),
    db: Session = Depends(get_db),
):
    if source == "real_user_traffic":
        mon = get_monitoring_summary(db, include_admin=False)
        lat = get_latency_series(db, include_admin=False)
        settings = get_or_create_settings(db)
        mem_mb = settings.default_memory_mb or 512

        time_series = []
        for idx, pt in enumerate(lat["series"]):
            pt_cost = compute_cost_breakdown(
                total_invocations=pt["requests"],
                avg_duration_ms=pt["avg_ms"],
                memory_mb=mem_mb,
                cost_per_gb_second=settings.cost_per_gb_second,
                cost_per_million_invocations=settings.cost_per_million_invocations,
            )["estimated_execution_cost_usd"]
            time_series.append(
                {
                    "tick": idx + 1,
                    "label": pt["bucket"],
                    "invocations": pt["requests"],
                    "successful": pt["successful"],
                    "failed": pt["client_errors"] + pt["server_errors"],
                    "throttled": 0,
                    "avg_latency_ms": pt["avg_ms"],
                    "p50_latency_ms": pt["p50_ms"],
                    "p95_latency_ms": pt["p95_ms"],
                    "p99_latency_ms": pt["p99_ms"],
                    "memory_utilization_pct": 0.0,
                    "concurrent_executions": max(1, round(pt["requests"] / 60.0)),
                    "throughput_rps": round(pt["requests"] / 60.0, 2),
                    "error_rate_pct": round(
                        ((pt["client_errors"] + pt["server_errors"]) / max(1, pt["requests"])) * 100.0,
                        2,
                    ),
                    "estimated_cost_usd": pt_cost,
                }
            )

        reqs = query_monitoring_requests(db, include_admin=False, limit=250, offset=0)["items"]
        hist = build_latency_histogram([r["duration_ms"] for r in reqs])
        total_cost = compute_cost_breakdown(
            total_invocations=mon["total_requests"],
            avg_duration_ms=mon["avg_response_ms"],
            memory_mb=mem_mb,
            cost_per_gb_second=settings.cost_per_gb_second,
            cost_per_million_invocations=settings.cost_per_million_invocations,
        )["estimated_execution_cost_usd"]

        return {
            "simulation_id": None,
            "simulation_name": "REAL USER TRAFFIC (SmartCart Live Telemetry)",
            "total_invocations": mon["total_requests"],
            "successful_executions": mon["successful_requests"],
            "failed_executions": mon["failed_requests"],
            "throttled_requests": 0,
            "error_percentage": mon["error_rate_pct"],
            "throttle_percentage": 0.0,
            "avg_latency_ms": mon["avg_response_ms"],
            "p50_latency_ms": mon["p50_latency_ms"],
            "p90_latency_ms": mon["p90_latency_ms"],
            "p95_latency_ms": mon["p95_latency_ms"],
            "p99_latency_ms": mon["p99_latency_ms"],
            "throughput_rps": round(mon["requests_per_minute"] / 60.0, 2),
            "avg_memory_utilization_pct": 0.0,
            "peak_concurrent_executions": max([p["concurrent_executions"] for p in time_series], default=0),
            "estimated_cost_usd": total_cost,
            "time_series": time_series,
            "latency_histogram": hist,
        }

    return get_performance_summary(db, simulation_id=simulation_id)


@router.get("/invocations")
def list_invocations(
    simulation_id: Optional[int] = None,
    status: Optional[str] = None,
    traffic_pattern: Optional[str] = None,
    min_duration_ms: Optional[float] = None,
    cold_start_only: bool = False,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return query_invocations(
        db=db,
        simulation_id=simulation_id,
        status=status,
        traffic_pattern=traffic_pattern,
        min_duration_ms=min_duration_ms,
        cold_start_only=cold_start_only,
        limit=limit,
        offset=offset,
    )
