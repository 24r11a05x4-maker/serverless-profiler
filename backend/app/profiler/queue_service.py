"""Local SQS-like queue simulator comparing Direct, Buffered, and Buffered Batch processing."""

import json
import math
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models import QueueSimulationRun
from app.profiler.cost_service import compute_cost_breakdown
from app.services.alert_service import evaluate_queue_alert
from app.services.settings_service import get_or_create_settings


def _simulate_queue_mode(
    mode_key: str,
    mode_label: str,
    total_messages: int,
    batch_size: int,
    processing_capacity_rps: float,
    base_processing_ms: float,
    failure_rate_pct: float,
    gb_rate: float,
    inv_rate: float,
) -> Dict[str, Any]:
    # Simulate an incoming burst over 10 arrival ticks where peak exceeds capacity
    arrival_ticks = 10
    arrivals_per_tick: List[int] = []
    weights = [0.6, 0.9, 1.8, 2.2, 1.5, 1.0, 0.8, 0.5, 0.4, 0.3]
    w_sum = sum(weights)
    for w in weights:
        arrivals_per_tick.append(max(1, int(round((w / w_sum) * total_messages))))
    diff = total_messages - sum(arrivals_per_tick)
    arrivals_per_tick[3] += diff

    effective_batch = 1 if mode_key in ("direct", "buffered") else max(1, batch_size)
    # Batching increases per-invocation throughput dramatically while adding modest per-item overhead
    batch_duration_ms = base_processing_ms + ((effective_batch - 1) * base_processing_ms * 0.12)

    if mode_key == "direct":
        # Direct synchronous processing drops/fails overflow above immediate capacity
        max_per_tick = max(1, int(round(processing_capacity_rps)))
        backlog = 0
        backlogs: List[int] = []
        processed = 0
        failed = 0
        wait_times: List[float] = []
        series: List[Dict[str, Any]] = []

        for t_idx, arriving in enumerate(arrivals_per_tick):
            accepted = min(arriving, max_per_tick)
            overflow = max(0, arriving - max_per_tick)
            tick_failed = overflow + int(round(accepted * (failure_rate_pct / 100.0)))
            tick_success = max(0, accepted - int(round(accepted * (failure_rate_pct / 100.0))))
            processed += tick_success
            failed += tick_failed
            backlogs.append(0)
            wait_times.append(base_processing_ms)
            series.append(
                {
                    "tick": f"T{t_idx + 1}",
                    "arrived": arriving,
                    "backlog": 0,
                    "processed": tick_success,
                    "failed": tick_failed,
                }
            )

        invocations = total_messages
        avg_wait = round(base_processing_ms, 2)
        max_backlog = 0
        avg_backlog = 0.0
        drain_sec = float(arrival_ticks)
        eff_throughput = round(processed / drain_sec, 2)
        dlq = failed
        notes = (
            "No buffer queue: spikes above processing capacity fail immediately instead of waiting, "
            "yielding zero backlog at the cost of dropped burst traffic."
        )
    else:
        # Buffered (batch=1) or Buffered Batch (batch=batch_size)
        # Consumer worker pool drains at processing_capacity_rps invocations/sec * effective_batch messages/sec
        drain_per_tick_msgs = max(1, int(round(processing_capacity_rps * effective_batch * (0.88 if mode_key == "buffered_batch" else 1.0))))
        backlog = 0
        backlogs = []
        processed = 0
        failed = 0
        wait_times = []
        series = []

        t_idx = 0
        while t_idx < arrival_ticks or backlog > 0:
            arriving = arrivals_per_tick[t_idx] if t_idx < arrival_ticks else 0
            backlog += arriving
            dispatched = min(backlog, drain_per_tick_msgs)
            backlog -= dispatched

            # Buffered queues retry transient failures once; remaining go to DLQ
            effective_fail_rate = (failure_rate_pct / 100.0) * 0.35
            tick_failed = int(round(dispatched * effective_fail_rate))
            tick_success = max(0, dispatched - tick_failed)
            processed += tick_success
            failed += tick_failed
            backlogs.append(backlog)

            est_wait_ms = ((backlog / max(1, drain_per_tick_msgs)) * 1000.0) + batch_duration_ms
            wait_times.append(est_wait_ms)
            if t_idx < 30:
                series.append(
                    {
                        "tick": f"T{t_idx + 1}",
                        "arrived": arriving,
                        "backlog": backlog,
                        "processed": tick_success,
                        "failed": tick_failed,
                    }
                )
            t_idx += 1
            if t_idx > 240:
                break

        invocations = max(1, math.ceil(total_messages / effective_batch))
        avg_wait = round(sum(wait_times) / len(wait_times), 2) if wait_times else 0.0
        max_backlog = max(backlogs) if backlogs else 0
        avg_backlog = round(sum(backlogs) / len(backlogs), 2) if backlogs else 0.0
        drain_sec = float(t_idx)
        eff_throughput = round(processed / max(1.0, drain_sec), 2)
        dlq = failed
        if mode_key == "buffered":
            notes = (
                "Single-message SQS buffer absorbs spikes cleanly and retries failures, "
                "but 1:1 invocation overhead causes sustained queue backlog during heavy bursts."
            )
        else:
            notes = (
                f"Buffered batching (batch size {effective_batch}) multiplies drain rate per invocation, "
                "shrinking queue wait time, backlog depth, and invocation costs simultaneously."
            )

    cost = compute_cost_breakdown(
        total_invocations=invocations,
        avg_duration_ms=batch_duration_ms,
        memory_mb=512,
        cost_per_gb_second=gb_rate,
        cost_per_million_invocations=inv_rate,
    )["estimated_execution_cost_usd"]

    return {
        "mode_key": mode_key,
        "mode_label": mode_label,
        "total_messages": total_messages,
        "processed_messages": processed,
        "failed_messages": failed,
        "dlq_messages": dlq,
        "invocations_required": invocations,
        "avg_queue_wait_ms": avg_wait,
        "max_queue_backlog": max_backlog,
        "avg_queue_backlog": avg_backlog,
        "effective_throughput_rps": eff_throughput,
        "total_drain_time_sec": drain_sec,
        "estimated_cost_usd": cost,
        "backlog_series": series,
        "notes": notes,
    }


def run_queue_simulation(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    settings = get_or_create_settings(db)
    total_messages = int(payload["total_messages"])
    batch_size = int(payload["batch_size"])
    capacity_rps = float(payload["processing_capacity_rps"])
    base_ms = float(payload["base_processing_ms"])
    failure_pct = float(payload["failure_rate_pct"])

    modes = [
        _simulate_queue_mode(
            "direct",
            "A. Direct Processing",
            total_messages,
            batch_size,
            capacity_rps,
            base_ms,
            failure_pct,
            settings.cost_per_gb_second,
            settings.cost_per_million_invocations,
        ),
        _simulate_queue_mode(
            "buffered",
            "B. Buffered Processing (Batch=1)",
            total_messages,
            batch_size,
            capacity_rps,
            base_ms,
            failure_pct,
            settings.cost_per_gb_second,
            settings.cost_per_million_invocations,
        ),
        _simulate_queue_mode(
            "buffered_batch",
            f"C. Buffered Batch Processing (Batch={batch_size})",
            total_messages,
            batch_size,
            capacity_rps,
            base_ms,
            failure_pct,
            settings.cost_per_gb_second,
            settings.cost_per_million_invocations,
        ),
    ]

    best_tp = max(modes, key=lambda m: m["effective_throughput_rps"])["mode_label"]
    lowest_cost = min(modes, key=lambda m: m["estimated_cost_usd"])["mode_label"]
    lowest_lat = min(modes, key=lambda m: m["avg_queue_wait_ms"])["mode_label"]

    peak_backlog = max(m["max_queue_backlog"] for m in modes)
    evaluate_queue_alert(db, payload["name"], peak_backlog)

    run = QueueSimulationRun(
        name=payload["name"],
        total_messages=total_messages,
        batch_size=batch_size,
        processing_capacity_rps=capacity_rps,
        base_processing_ms=base_ms,
        failure_rate_pct=failure_pct,
        results_json=json.dumps(
            {
                "modes": modes,
                "best_throughput_mode": best_tp,
                "lowest_cost_mode": lowest_cost,
                "lowest_latency_mode": lowest_lat,
            }
        ),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    return _serialize_queue_run(run)


def _serialize_queue_run(run: QueueSimulationRun) -> Dict[str, Any]:
    parsed = json.loads(run.results_json)
    return {
        "id": run.id,
        "name": run.name,
        "total_messages": run.total_messages,
        "batch_size": run.batch_size,
        "processing_capacity_rps": run.processing_capacity_rps,
        "base_processing_ms": run.base_processing_ms,
        "failure_rate_pct": run.failure_rate_pct,
        "modes": parsed["modes"],
        "best_throughput_mode": parsed["best_throughput_mode"],
        "lowest_cost_mode": parsed["lowest_cost_mode"],
        "lowest_latency_mode": parsed["lowest_latency_mode"],
        "created_at": run.created_at,
    }


def list_queue_simulations(db: Session, limit: int = 15) -> List[Dict[str, Any]]:
    rows = (
        db.query(QueueSimulationRun)
        .order_by(QueueSimulationRun.created_at.desc(), QueueSimulationRun.id.desc())
        .limit(limit)
        .all()
    )
    return [_serialize_queue_run(r) for r in rows]
