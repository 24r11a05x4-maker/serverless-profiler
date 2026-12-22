"""Deterministic rule-based recommendation engine backed by simulated metrics."""

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import QueueSimulationRun, SimulationRun
from app.profiler.cost_service import analyze_cost
from app.profiler.metrics_service import get_latest_simulation
from app.services.settings_service import get_or_create_settings


def generate_recommendations(db: Session, simulation_id: Optional[int] = None) -> Dict[str, Any]:
    """Evaluate real simulated telemetry against rules to produce actionable recommendations."""
    settings = get_or_create_settings(db)
    sim: Optional[SimulationRun] = (
        db.query(SimulationRun).filter(SimulationRun.id == simulation_id).first()
        if simulation_id is not None
        else get_latest_simulation(db)
    )

    if not sim:
        return {
            "simulation_id": None,
            "simulation_name": "No Simulation Data",
            "recommendations": [],
            "evaluated_at": datetime.now(timezone.utc),
        }

    recommendations: List[Dict[str, Any]] = []
    total_inv = max(1, sim.total_invocations)
    error_rate = round((sim.failed_executions / total_inv) * 100.0, 2)
    throttle_rate = round((sim.throttled_requests / total_inv) * 100.0, 2)

    # Rule 1: High P95 Latency
    if sim.p95_latency_ms > settings.latency_p95_threshold_ms:
        recommendations.append(
            {
                "id": "rec-high-p95-latency",
                "category": "Latency",
                "severity": "critical" if sim.p95_latency_ms > settings.latency_p95_threshold_ms * 1.4 else "warning",
                "issue_identified": (
                    f"High P95 latency ({sim.p95_latency_ms:.1f} ms) exceeds target threshold "
                    f"of {settings.latency_p95_threshold_ms:.1f} ms."
                ),
                "supporting_metrics": {
                    "p50_latency_ms": round(sim.p50_latency_ms, 2),
                    "p95_latency_ms": round(sim.p95_latency_ms, 2),
                    "p99_latency_ms": round(sim.p99_latency_ms, 2),
                    "threshold_ms": settings.latency_p95_threshold_ms,
                },
                "suggested_action": (
                    "Investigate slow execution paths, reduce cold-start overhead, or increase memory allocation "
                    f"from {sim.memory_mb} MB to unlock higher vCPU allocation."
                ),
                "expected_benefit": "Projected 22%–38% reduction in P95/P99 tail latency.",
                "possible_tradeoff": "Higher memory tier can raise per-millisecond GB-second pricing if CPU speedup is sub-linear.",
            }
        )

    # Rule 2: High Throttling
    if throttle_rate > settings.throttle_rate_threshold_pct:
        recommended_limit = max(sim.concurrency_limit + 15, int(round(sim.peak_concurrent_executions * 1.45)))
        recommendations.append(
            {
                "id": "rec-high-throttling",
                "category": "Concurrency",
                "severity": "critical" if throttle_rate > 12.0 else "warning",
                "issue_identified": (
                    f"Concurrency throttling impacted {sim.throttled_requests} invocations ({throttle_rate:.2f}%)."
                ),
                "supporting_metrics": {
                    "throttled_requests": sim.throttled_requests,
                    "throttle_rate_pct": throttle_rate,
                    "concurrency_limit": sim.concurrency_limit,
                    "peak_concurrent_executions": sim.peak_concurrent_executions,
                },
                "suggested_action": (
                    f"Raise concurrency limit from {sim.concurrency_limit} to ~{recommended_limit} or introduce "
                    "a buffered queue with batching to smooth traffic spikes."
                ),
                "expected_benefit": "Eliminates 429 throttling drops and increases effective throughput.",
                "possible_tradeoff": "Higher peak concurrency increases downstream database connection pressure.",
            }
        )

    # Rule 3: Queue Backlog (from latest QueueSimulationRun)
    latest_queue = (
        db.query(QueueSimulationRun)
        .order_by(QueueSimulationRun.created_at.desc(), QueueSimulationRun.id.desc())
        .first()
    )
    if latest_queue:
        q_data = json.loads(latest_queue.results_json)
        buffered_mode = next((m for m in q_data["modes"] if m["mode_key"] == "buffered"), None)
        batch_mode = next((m for m in q_data["modes"] if m["mode_key"] == "buffered_batch"), None)
        if buffered_mode and buffered_mode["max_queue_backlog"] > settings.queue_backlog_threshold:
            recommendations.append(
                {
                    "id": "rec-queue-backlog",
                    "category": "Queue & Batching",
                    "severity": "warning",
                    "issue_identified": (
                        f"Unbatched queue backlog peaked at {buffered_mode['max_queue_backlog']} messages "
                        f"in '{latest_queue.name}'."
                    ),
                    "supporting_metrics": {
                        "unbatched_max_backlog": buffered_mode["max_queue_backlog"],
                        "batched_max_backlog": batch_mode["max_queue_backlog"] if batch_mode else 0,
                        "configured_batch_size": latest_queue.batch_size,
                        "threshold": settings.queue_backlog_threshold,
                    },
                    "suggested_action": (
                        f"Enable buffered batch processing (batch size {latest_queue.batch_size}) and scale "
                        "consumer capacity during burst windows."
                    ),
                    "expected_benefit": (
                        f"Reduces invocations from {buffered_mode['invocations_required']} to "
                        f"{batch_mode['invocations_required'] if batch_mode else 'N/A'} and accelerates queue drain."
                    ),
                    "possible_tradeoff": "Larger batches increase per-invocation duration and blast radius if a batch fails.",
                }
            )

    # Rule 4: Excessive Memory Allocation vs Memory Saturation
    if sim.avg_memory_utilization_pct < 38.0 and sim.memory_mb > 256:
        recommendations.append(
            {
                "id": "rec-excessive-memory",
                "category": "Memory Sizing",
                "severity": "info",
                "issue_identified": (
                    f"Over-provisioned memory: only {sim.avg_memory_utilization_pct:.1f}% of {sim.memory_mb} MB "
                    "is actively utilized."
                ),
                "supporting_metrics": {
                    "allocated_memory_mb": sim.memory_mb,
                    "avg_memory_utilization_pct": round(sim.avg_memory_utilization_pct, 2),
                    "avg_duration_ms": round(sim.avg_duration_ms, 2),
                },
                "suggested_action": (
                    f"Benchmark a smaller memory tier (e.g., {max(128, sim.memory_mb // 2)} MB) in the Workload Simulator "
                    "and compare Cost per 1K requests."
                ),
                "expected_benefit": "Up to 25%–45% compute cost reduction if workload is I/O bound.",
                "possible_tradeoff": "Reduced vCPU allocation may slightly increase CPU-bound processing duration.",
            }
        )
    elif sim.avg_memory_utilization_pct > settings.memory_utilization_threshold_pct:
        recommendations.append(
            {
                "id": "rec-memory-pressure",
                "category": "Memory Sizing",
                "severity": "critical",
                "issue_identified": (
                    f"Memory pressure risk: average utilization reached {sim.avg_memory_utilization_pct:.1f}% "
                    f"of {sim.memory_mb} MB."
                ),
                "supporting_metrics": {
                    "allocated_memory_mb": sim.memory_mb,
                    "avg_memory_utilization_pct": round(sim.avg_memory_utilization_pct, 2),
                    "error_rate_pct": error_rate,
                },
                "suggested_action": f"Increase memory allocation from {sim.memory_mb} MB to {min(10240, sim.memory_mb * 2)} MB.",
                "expected_benefit": "Prevents out-of-memory failures and accelerates execution via higher vCPU share.",
                "possible_tradeoff": "Higher per-GB-second rate unless duration speedup offsets memory price.",
            }
        )

    # Rule 5: Error Rate
    if error_rate > settings.error_rate_threshold_pct:
        recommendations.append(
            {
                "id": "rec-high-error-rate",
                "category": "Reliability",
                "severity": "critical",
                "issue_identified": f"Execution error rate ({error_rate:.2f}%) exceeds {settings.error_rate_threshold_pct:.1f}% limit.",
                "supporting_metrics": {
                    "failed_executions": sim.failed_executions,
                    "total_invocations": sim.total_invocations,
                    "error_rate_pct": error_rate,
                },
                "suggested_action": "Inspect failed invocations in Performance Monitoring, add retry/DLQ buffering, and relieve resource contention.",
                "expected_benefit": "Improves workload reliability and prevents silent data loss during bursts.",
                "possible_tradeoff": "Retries add duplicate downstream calls if handlers are not idempotent.",
            }
        )

    # Rule 6: Cost Optimization Check
    cost_analysis = analyze_cost(
        db,
        {
            "total_invocations": max(10000, sim.total_invocations * 100),
            "avg_duration_ms": max(10.0, sim.avg_duration_ms),
            "memory_mb": sim.memory_mb,
        },
    )
    if cost_analysis["potential_savings_pct"] >= 5.0 and cost_analysis["optimal_memory_mb"] != sim.memory_mb:
        recommendations.append(
            {
                "id": "rec-cost-optimization",
                "category": "Cost Optimization",
                "severity": "info",
                "issue_identified": (
                    f"Sub-optimal memory-to-duration cost ratio at {sim.memory_mb} MB "
                    f"(projected {cost_analysis['potential_savings_pct']:.1f}% savings available)."
                ),
                "supporting_metrics": {
                    "current_memory_mb": sim.memory_mb,
                    "optimal_memory_mb": cost_analysis["optimal_memory_mb"],
                    "potential_savings_pct": cost_analysis["potential_savings_pct"],
                    "cost_per_1k_requests": cost_analysis["cost_per_1k_requests"],
                },
                "suggested_action": (
                    f"Test {cost_analysis['optimal_memory_mb']} MB configuration and save an Experiment to verify latency vs. cost delta."
                ),
                "expected_benefit": f"Reduces projected execution spend by ~{cost_analysis['potential_savings_pct']:.1f}%.",
                "possible_tradeoff": "Requires re-validating P95 latency SLA under the new memory tier.",
            }
        )

    return {
        "simulation_id": sim.id,
        "simulation_name": sim.name,
        "recommendations": recommendations,
        "evaluated_at": datetime.now(timezone.utc),
    }
