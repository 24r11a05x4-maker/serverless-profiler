"""Experiment persistence and multi-configuration comparison service."""

from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models import Experiment, SimulationRun
from app.profiler.simulator import run_simulation_sync


def create_experiment(db: Session, payload: Dict[str, Any]) -> Experiment:
    sim_id = payload.get("simulation_id")
    sim: SimulationRun | None = None
    if sim_id is not None:
        sim = db.query(SimulationRun).filter(SimulationRun.id == sim_id).first()

    if sim is not None:
        total_inv = max(1, sim.total_invocations)
        err_rate = round((sim.failed_executions / total_inv) * 100.0, 2)
        thr_rate = round((sim.throttled_requests / total_inv) * 100.0, 2)
        cost_1k = round((sim.estimated_cost_usd / total_inv) * 1000.0, 6)
        exp = Experiment(
            name=payload["name"],
            description=payload.get("description"),
            simulation_id=sim.id,
            traffic_pattern=sim.traffic_pattern,
            total_requests=sim.total_requests,
            requests_per_second=sim.requests_per_second,
            test_duration_sec=sim.test_duration_sec,
            memory_mb=sim.memory_mb,
            concurrency_limit=sim.concurrency_limit,
            batch_size=sim.batch_size,
            base_processing_ms=sim.base_processing_ms,
            avg_duration_ms=round(sim.avg_duration_ms, 2),
            p50_latency_ms=round(sim.p50_latency_ms, 2),
            p95_latency_ms=round(sim.p95_latency_ms, 2),
            p99_latency_ms=round(sim.p99_latency_ms, 2),
            throughput_rps=round(sim.throughput_rps, 2),
            error_rate_pct=err_rate,
            throttle_rate_pct=thr_rate,
            memory_utilization_pct=round(sim.avg_memory_utilization_pct, 2),
            peak_concurrency=sim.peak_concurrent_executions,
            estimated_cost_usd=round(sim.estimated_cost_usd, 6),
            cost_per_1k_requests=cost_1k,
        )
    else:
        sim_result = run_simulation_sync(
            db,
            {
                "name": f"Exp: {payload['name']}",
                "total_requests": payload["total_requests"],
                "requests_per_second": payload["requests_per_second"],
                "test_duration_sec": payload["test_duration_sec"],
                "traffic_pattern": payload["traffic_pattern"],
                "memory_mb": payload["memory_mb"],
                "concurrency_limit": payload["concurrency_limit"],
                "batch_size": payload.get("batch_size", 1),
                "base_processing_ms": payload["base_processing_ms"],
            },
        )
        total_inv = max(1, sim_result["total_invocations"])
        err_rate = round((sim_result["failed_executions"] / total_inv) * 100.0, 2)
        thr_rate = round((sim_result["throttled_requests"] / total_inv) * 100.0, 2)
        cost_1k = round((sim_result["estimated_cost_usd"] / total_inv) * 1000.0, 6)
        exp = Experiment(
            name=payload["name"],
            description=payload.get("description"),
            simulation_id=sim_result["id"],
            traffic_pattern=sim_result["traffic_pattern"],
            total_requests=sim_result["total_requests"],
            requests_per_second=sim_result["requests_per_second"],
            test_duration_sec=sim_result["test_duration_sec"],
            memory_mb=sim_result["memory_mb"],
            concurrency_limit=sim_result["concurrency_limit"],
            batch_size=sim_result["batch_size"],
            base_processing_ms=sim_result["base_processing_ms"],
            avg_duration_ms=sim_result["avg_duration_ms"],
            p50_latency_ms=sim_result["p50_latency_ms"],
            p95_latency_ms=sim_result["p95_latency_ms"],
            p99_latency_ms=sim_result["p99_latency_ms"],
            throughput_rps=sim_result["throughput_rps"],
            error_rate_pct=err_rate,
            throttle_rate_pct=thr_rate,
            memory_utilization_pct=sim_result["avg_memory_utilization_pct"],
            peak_concurrency=sim_result["peak_concurrent_executions"],
            estimated_cost_usd=sim_result["estimated_cost_usd"],
            cost_per_1k_requests=cost_1k,
        )

    db.add(exp)
    db.commit()
    db.refresh(exp)
    return exp


def list_experiments(db: Session) -> List[Experiment]:
    return db.query(Experiment).order_by(Experiment.created_at.desc(), Experiment.id.desc()).all()


def delete_experiment(db: Session, experiment_id: int) -> bool:
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        return False
    db.delete(exp)
    db.commit()
    return True


def compare_experiments(db: Session, experiment_ids: List[int]) -> Dict[str, Any]:
    experiments = (
        db.query(Experiment)
        .filter(Experiment.id.in_(experiment_ids))
        .order_by(Experiment.id.asc())
        .all()
    )
    if len(experiments) < 2:
        raise ValueError("At least two valid experiments are required for comparison.")

    best_p95 = min(experiments, key=lambda e: e.p95_latency_ms)
    best_tp = max(experiments, key=lambda e: e.throughput_rps)
    best_err = min(experiments, key=lambda e: e.error_rate_pct)
    best_mem = min(experiments, key=lambda e: abs(65.0 - e.memory_utilization_pct))
    best_cost = min(experiments, key=lambda e: e.cost_per_1k_requests)

    winners = {
        "lowest_p95_latency": {
            "experiment_id": best_p95.id,
            "name": best_p95.name,
            "value": best_p95.p95_latency_ms,
            "unit": "ms",
        },
        "highest_throughput": {
            "experiment_id": best_tp.id,
            "name": best_tp.name,
            "value": best_tp.throughput_rps,
            "unit": "RPS",
        },
        "lowest_error_rate": {
            "experiment_id": best_err.id,
            "name": best_err.name,
            "value": best_err.error_rate_pct,
            "unit": "%",
        },
        "optimal_memory_efficiency": {
            "experiment_id": best_mem.id,
            "name": best_mem.name,
            "value": best_mem.memory_utilization_pct,
            "unit": "%",
        },
        "lowest_cost_per_1k": {
            "experiment_id": best_cost.id,
            "name": best_cost.name,
            "value": best_cost.cost_per_1k_requests,
            "unit": "USD",
        },
    }

    baseline = experiments[0]
    deltas: List[Dict[str, Any]] = []
    for exp in experiments:
        lat_delta = (
            round(((exp.p95_latency_ms - baseline.p95_latency_ms) / baseline.p95_latency_ms) * 100.0, 2)
            if baseline.p95_latency_ms > 0
            else 0.0
        )
        tp_delta = (
            round(((exp.throughput_rps - baseline.throughput_rps) / baseline.throughput_rps) * 100.0, 2)
            if baseline.throughput_rps > 0
            else 0.0
        )
        cost_delta = (
            round(((exp.cost_per_1k_requests - baseline.cost_per_1k_requests) / baseline.cost_per_1k_requests) * 100.0, 2)
            if baseline.cost_per_1k_requests > 0
            else 0.0
        )
        deltas.append(
            {
                "experiment_id": exp.id,
                "name": exp.name,
                "p95_latency_delta_pct": lat_delta,
                "throughput_delta_pct": tp_delta,
                "cost_delta_pct": cost_delta,
            }
        )

    return {
        "experiments": experiments,
        "winners": winners,
        "deltas": deltas,
    }
