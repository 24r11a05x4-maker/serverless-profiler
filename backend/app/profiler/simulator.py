"""Workload simulation engine supporting real-time ticks, Start/Stop/Reset, and traffic profiles."""

import json
import math
import random
import threading
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import InvocationLog, SimulationRun
from app.profiler.cost_service import compute_cost_breakdown
from app.profiler.metrics_service import compute_percentile
from app.services.alert_service import evaluate_simulation_alerts
from app.services.settings_service import get_or_create_settings

# Track stop signals for running background simulations
_STOP_EVENTS: Dict[int, threading.Event] = {}
_LOCK = threading.Lock()


def serialize_simulation(sim: SimulationRun) -> Dict[str, Any]:
    return {
        "id": sim.id,
        "name": sim.name,
        "status": sim.status,
        "total_requests": sim.total_requests,
        "requests_per_second": sim.requests_per_second,
        "test_duration_sec": sim.test_duration_sec,
        "traffic_pattern": sim.traffic_pattern,
        "memory_mb": sim.memory_mb,
        "concurrency_limit": sim.concurrency_limit,
        "batch_size": sim.batch_size,
        "base_processing_ms": sim.base_processing_ms,
        "progress_pct": round(sim.progress_pct, 1),
        "processed_requests": sim.processed_requests,
        "total_invocations": sim.total_invocations,
        "successful_executions": sim.successful_executions,
        "failed_executions": sim.failed_executions,
        "throttled_requests": sim.throttled_requests,
        "avg_duration_ms": round(sim.avg_duration_ms, 2),
        "p50_latency_ms": round(sim.p50_latency_ms, 2),
        "p90_latency_ms": round(sim.p90_latency_ms, 2),
        "p95_latency_ms": round(sim.p95_latency_ms, 2),
        "p99_latency_ms": round(sim.p99_latency_ms, 2),
        "throughput_rps": round(sim.throughput_rps, 2),
        "avg_memory_utilization_pct": round(sim.avg_memory_utilization_pct, 2),
        "peak_concurrent_executions": sim.peak_concurrent_executions,
        "avg_concurrent_executions": round(sim.avg_concurrent_executions, 2),
        "estimated_cost_usd": round(sim.estimated_cost_usd, 6),
        "time_series": json.loads(sim.time_series_json or "[]"),
        "created_at": sim.created_at,
        "completed_at": sim.completed_at,
    }


def _distribute_requests(total_requests: int, duration_sec: int, pattern: str, rng: random.Random) -> List[int]:
    """Distribute total_requests across duration_sec buckets according to traffic pattern."""
    ticks = max(2, duration_sec)
    weights: List[float] = []
    for t in range(ticks):
        if pattern == "constant":
            weights.append(1.0)
        elif pattern == "bursty":
            # Periodic spikes every ~4 seconds
            is_spike = (t % 4 == 1) or (t % 7 == 3)
            weights.append(2.6 if is_spike else 0.55)
        elif pattern == "gradual_increase":
            weights.append(0.35 + (1.65 * t / max(1, ticks - 1)))
        elif pattern == "random":
            weights.append(rng.uniform(0.3, 2.1))
        else:
            weights.append(1.0)

    weight_sum = sum(weights) or 1.0
    counts = [max(1, int(round((w / weight_sum) * total_requests))) for w in weights]
    diff = total_requests - sum(counts)
    idx = 0
    while diff != 0:
        pos = idx % ticks
        if diff > 0:
            counts[pos] += 1
            diff -= 1
        elif counts[pos] > 1:
            counts[pos] -= 1
            diff += 1
        idx += 1
    return counts


def _simulate_tick(
    tick_idx: int,
    requests_in_tick: int,
    sim: SimulationRun,
    warm_pool: int,
    req_index_start: int,
    rng: random.Random,
    cost_per_gb_sec: float,
    cost_per_million_inv: float,
) -> Dict[str, Any]:
    """Simulate a single 1-second slice of serverless execution."""
    batch_size = max(1, sim.batch_size)
    invocations_in_tick = max(1, math.ceil(requests_in_tick / batch_size))

    # Memory scaling speeds up CPU-bound processing relative to 512MB baseline
    mem_speed_factor = max(0.42, min(1.85, (512.0 / sim.memory_mb) ** 0.35))
    batch_overhead_ms = (batch_size - 1) * (sim.base_processing_ms * 0.14)
    effective_base_ms = (sim.base_processing_ms * mem_speed_factor) + batch_overhead_ms

    # Estimate required concurrency using Little's Law: L = lambda * W
    est_concurrency = max(1, math.ceil(invocations_in_tick * (effective_base_ms / 1000.0) * 1.15))
    throttled_count = max(0, est_concurrency - sim.concurrency_limit)
    if throttled_count > 0:
        # Scale throttled invocations proportionally when concurrency saturates
        saturation_ratio = sim.concurrency_limit / max(1, est_concurrency)
        accepted_invocations = max(1, int(round(invocations_in_tick * saturation_ratio)))
        throttled_invocations = max(0, invocations_in_tick - accepted_invocations)
    else:
        accepted_invocations = invocations_in_tick
        throttled_invocations = 0

    active_concurrency = min(est_concurrency, sim.concurrency_limit)
    cold_starts_needed = max(0, active_concurrency - warm_pool)
    new_warm_pool = max(warm_pool, active_concurrency)

    # Contention penalty when concurrency approaches limit
    load_ratio = active_concurrency / max(1, sim.concurrency_limit)
    contention_factor = 1.0 + (0.45 * (load_ratio ** 2) if load_ratio > 0.7 else 0.05 * load_ratio)

    # Memory consumption model
    base_mem_footprint = 115.0 + (batch_size * 14.0) + (sim.base_processing_ms * 0.18)
    mem_pressure_ratio = base_mem_footprint / max(128, sim.memory_mb)

    logs: List[InvocationLog] = []
    durations: List[float] = []
    mem_utils: List[float] = []
    success_count = 0
    failed_count = 0

    # Cap detailed InvocationLog rows per tick to keep SQLite snappy on huge runs while tracking exact totals
    max_logs_per_tick = 150
    log_stride = max(1, math.ceil(invocations_in_tick / max_logs_per_tick))

    for i in range(invocations_in_tick):
        req_idx = req_index_start + i
        offset_ms = (tick_idx * 1000.0) + (i / max(1, invocations_in_tick)) * 950.0

        if i >= accepted_invocations:
            if i % log_stride == 0:
                logs.append(
                    InvocationLog(
                        simulation_id=sim.id,
                        request_index=req_idx,
                        timestamp_offset_ms=round(offset_ms, 1),
                        duration_ms=0.0,
                        memory_used_mb=0.0,
                        memory_allocated_mb=sim.memory_mb,
                        status="throttled",
                        cold_start=False,
                        concurrent_count=active_concurrency,
                        traffic_pattern=sim.traffic_pattern,
                        error_message="429 Concurrency limit exceeded",
                    )
                )
            continue

        is_cold = i < cold_starts_needed
        cold_penalty = rng.uniform(110.0, 240.0) if is_cold else 0.0
        jitter = rng.lognormvariate(0.0, 0.18)
        duration_ms = round(max(8.0, (effective_base_ms * contention_factor * jitter) + cold_penalty), 2)

        mem_used = min(
            float(sim.memory_mb),
            round(base_mem_footprint * rng.uniform(0.86, 1.14), 1),
        )
        mem_util_pct = min(99.5, round((mem_used / sim.memory_mb) * 100.0, 2))

        fail_prob = 0.006
        if mem_pressure_ratio > 0.88:
            fail_prob += (mem_pressure_ratio - 0.88) * 0.45
        if load_ratio > 0.88:
            fail_prob += (load_ratio - 0.88) * 0.22

        is_failed = rng.random() < fail_prob
        status = "failed" if is_failed else "success"
        err_msg = None
        if is_failed:
            failed_count += 1
            err_msg = (
                "MemoryLimitExceeded: runtime heap saturated"
                if mem_pressure_ratio > 0.9
                else "DownstreamTimeoutError: execution aborted"
            )
        else:
            success_count += 1

        durations.append(duration_ms)
        mem_utils.append(mem_util_pct)

        if i % log_stride == 0:
            logs.append(
                InvocationLog(
                    simulation_id=sim.id,
                    request_index=req_idx,
                    timestamp_offset_ms=round(offset_ms, 1),
                    duration_ms=duration_ms,
                    memory_used_mb=mem_used,
                    memory_allocated_mb=sim.memory_mb,
                    status=status,
                    cold_start=is_cold,
                    concurrent_count=active_concurrency,
                    traffic_pattern=sim.traffic_pattern,
                    error_message=err_msg,
                )
            )

    sorted_d = sorted(durations)
    avg_lat = round(sum(durations) / len(durations), 2) if durations else 0.0
    p50 = compute_percentile(sorted_d, 50)
    p95 = compute_percentile(sorted_d, 95)
    p99 = compute_percentile(sorted_d, 99)
    avg_mem_pct = round(sum(mem_utils) / len(mem_utils), 2) if mem_utils else 0.0

    tick_cost = compute_cost_breakdown(
        total_invocations=accepted_invocations,
        avg_duration_ms=avg_lat,
        memory_mb=sim.memory_mb,
        cost_per_gb_second=cost_per_gb_sec,
        cost_per_million_invocations=cost_per_million_inv,
    )["estimated_execution_cost_usd"]

    throughput = round((success_count * batch_size) / 1.0, 2)
    err_rate = round((failed_count / max(1, invocations_in_tick)) * 100.0, 2)

    point = {
        "tick": tick_idx + 1,
        "label": f"{tick_idx + 1}s",
        "invocations": invocations_in_tick,
        "successful": success_count,
        "failed": failed_count,
        "throttled": throttled_invocations,
        "avg_latency_ms": avg_lat,
        "p50_latency_ms": p50,
        "p95_latency_ms": p95,
        "p99_latency_ms": p99,
        "memory_utilization_pct": avg_mem_pct,
        "concurrent_executions": active_concurrency,
        "throughput_rps": throughput,
        "error_rate_pct": err_rate,
        "estimated_cost_usd": tick_cost,
    }

    return {
        "point": point,
        "logs": logs,
        "durations": durations,
        "mem_utils": mem_utils,
        "warm_pool": new_warm_pool,
        "invocations_in_tick": invocations_in_tick,
        "accepted": accepted_invocations,
        "success": success_count,
        "failed": failed_count,
        "throttled": throttled_invocations,
        "concurrency": active_concurrency,
        "cost_usd": tick_cost,
    }


def _execute_simulation_loop(sim_id: int, sleep_between_ticks: bool, seed: Optional[int] = None) -> None:
    db = SessionLocal()
    stop_event = _STOP_EVENTS.get(sim_id)
    try:
        sim = db.query(SimulationRun).filter(SimulationRun.id == sim_id).first()
        if not sim:
            return

        settings = get_or_create_settings(db)
        rng = random.Random(seed if seed is not None else sim_id * 997 + int(time.time()))
        tick_requests = _distribute_requests(
            sim.total_requests, sim.test_duration_sec, sim.traffic_pattern, rng
        )

        all_durations: List[float] = []
        all_mem_utils: List[float] = []
        concurrencies: List[int] = []
        time_series: List[Dict[str, Any]] = []
        warm_pool = 0
        req_cursor = 1
        processed_requests = 0

        total_inv = 0
        total_succ = 0
        total_fail = 0
        total_throt = 0
        total_cost = 0.0

        total_ticks = len(tick_requests)
        tick_delay = min(0.35, max(0.12, 3.0 / max(1, total_ticks))) if sleep_between_ticks else 0.0

        for idx, reqs in enumerate(tick_requests):
            if stop_event and stop_event.is_set():
                sim.status = "stopped"
                sim.completed_at = datetime.now(timezone.utc)
                db.commit()
                return

            tick_res = _simulate_tick(
                tick_idx=idx,
                requests_in_tick=reqs,
                sim=sim,
                warm_pool=warm_pool,
                req_index_start=req_cursor,
                rng=rng,
                cost_per_gb_sec=settings.cost_per_gb_second,
                cost_per_million_inv=settings.cost_per_million_invocations,
            )

            warm_pool = tick_res["warm_pool"]
            req_cursor += tick_res["invocations_in_tick"]
            processed_requests += reqs
            total_inv += tick_res["invocations_in_tick"]
            total_succ += tick_res["success"]
            total_fail += tick_res["failed"]
            total_throt += tick_res["throttled"]
            total_cost += tick_res["cost_usd"]
            all_durations.extend(tick_res["durations"])
            all_mem_utils.extend(tick_res["mem_utils"])
            concurrencies.append(tick_res["concurrency"])
            time_series.append(tick_res["point"])

            if tick_res["logs"]:
                db.add_all(tick_res["logs"])

            sorted_d = sorted(all_durations)
            elapsed_ticks = idx + 1
            sim.processed_requests = min(sim.total_requests, processed_requests)
            sim.progress_pct = round((elapsed_ticks / total_ticks) * 100.0, 1)
            sim.total_invocations = total_inv
            sim.successful_executions = total_succ
            sim.failed_executions = total_fail
            sim.throttled_requests = total_throt
            sim.avg_duration_ms = round(sum(all_durations) / len(all_durations), 2) if all_durations else 0.0
            sim.p50_latency_ms = compute_percentile(sorted_d, 50)
            sim.p90_latency_ms = compute_percentile(sorted_d, 90)
            sim.p95_latency_ms = compute_percentile(sorted_d, 95)
            sim.p99_latency_ms = compute_percentile(sorted_d, 99)
            sim.throughput_rps = round((total_succ * sim.batch_size) / elapsed_ticks, 2)
            sim.avg_memory_utilization_pct = (
                round(sum(all_mem_utils) / len(all_mem_utils), 2) if all_mem_utils else 0.0
            )
            sim.peak_concurrent_executions = max(concurrencies) if concurrencies else 0
            sim.avg_concurrent_executions = (
                round(sum(concurrencies) / len(concurrencies), 2) if concurrencies else 0.0
            )
            sim.estimated_cost_usd = round(total_cost, 6)
            sim.time_series_json = json.dumps(time_series)
            db.commit()

            if tick_delay > 0 and idx < total_ticks - 1:
                time.sleep(tick_delay)

        sim.status = "completed"
        sim.progress_pct = 100.0
        sim.completed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(sim)
        evaluate_simulation_alerts(db, sim)
    finally:
        with _LOCK:
            _STOP_EVENTS.pop(sim_id, None)
        db.close()


def start_simulation(db: Session, config: Dict[str, Any], seed: Optional[int] = None) -> Dict[str, Any]:
    """Create a SimulationRun and execute either asynchronously or synchronously."""
    sim = SimulationRun(
        name=config["name"],
        status="running",
        total_requests=int(config["total_requests"]),
        requests_per_second=float(config["requests_per_second"]),
        test_duration_sec=int(config["test_duration_sec"]),
        traffic_pattern=str(config["traffic_pattern"]),
        memory_mb=int(config["memory_mb"]),
        concurrency_limit=int(config["concurrency_limit"]),
        batch_size=int(config.get("batch_size", 1)),
        base_processing_ms=float(config["base_processing_ms"]),
    )
    db.add(sim)
    db.commit()
    db.refresh(sim)

    run_async = bool(config.get("run_async", False))
    if run_async:
        stop_event = threading.Event()
        with _LOCK:
            _STOP_EVENTS[sim.id] = stop_event
        thread = threading.Thread(
            target=_execute_simulation_loop,
            args=(sim.id, True, seed),
            daemon=True,
        )
        thread.start()
        return serialize_simulation(sim)

    _execute_simulation_loop(sim.id, sleep_between_ticks=False, seed=seed)
    db.refresh(sim)
    return serialize_simulation(sim)


def run_simulation_sync(db: Session, config: Dict[str, Any], seed: Optional[int] = None) -> Dict[str, Any]:
    cfg = dict(config)
    cfg["run_async"] = False
    return start_simulation(db, cfg, seed=seed)


def stop_simulation(db: Session, simulation_id: int) -> Optional[Dict[str, Any]]:
    sim = db.query(SimulationRun).filter(SimulationRun.id == simulation_id).first()
    if not sim:
        return None
    with _LOCK:
        ev = _STOP_EVENTS.get(simulation_id)
        if ev:
            ev.set()
    if sim.status == "running":
        sim.status = "stopped"
        sim.completed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(sim)
    return serialize_simulation(sim)


def get_simulation(db: Session, simulation_id: int) -> Optional[Dict[str, Any]]:
    sim = db.query(SimulationRun).filter(SimulationRun.id == simulation_id).first()
    return serialize_simulation(sim) if sim else None


def list_simulations(db: Session, limit: int = 20) -> List[Dict[str, Any]]:
    runs = (
        db.query(SimulationRun)
        .order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc())
        .limit(limit)
        .all()
    )
    return [serialize_simulation(r) for r in runs]
