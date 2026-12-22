"""Concurrency analyzer comparing Low, Medium, and High concurrency limits."""

import json
import math
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models import ConcurrencyAnalysisRun
from app.profiler.cost_service import compute_cost_breakdown
from app.services.settings_service import get_or_create_settings


def _evaluate_tier(
    tier_label: str,
    limit: int,
    rps: float,
    base_processing_ms: float,
    memory_mb: int,
    gb_rate: float,
    inv_rate: float,
    window_sec: int = 10,
) -> Dict[str, Any]:
    mem_speed_factor = max(0.45, min(1.85, (512.0 / memory_mb) ** 0.35))
    effective_ms = base_processing_ms * mem_speed_factor
    total_requests = int(round(rps * window_sec))

    # Required concurrency under peak burst (1.35x burst factor) vs steady state
    steady_needed = max(1, math.ceil(rps * (effective_ms / 1000.0)))
    peak_needed = max(steady_needed, math.ceil(steady_needed * 1.35))

    max_conc = min(limit, peak_needed)
    avg_conc = round(min(float(limit), steady_needed * 0.92), 2)

    # Throughput capacity capped by concurrency / duration
    max_capacity_rps = (limit / max(0.01, effective_ms / 1000.0))
    effective_rps = round(min(rps, max_capacity_rps), 2)
    throttled = max(0, int(round((rps - effective_rps) * window_sec)))
    throttle_pct = round((throttled / max(1, total_requests)) * 100.0, 2)

    # Contention latency & P95 tail
    utilization = min(1.0, steady_needed / max(1, limit))
    queue_penalty = 1.0 + (0.65 * (utilization ** 2) if utilization > 0.72 else 0.08 * utilization)
    avg_lat = round(effective_ms * queue_penalty, 2)
    p95_lat = round(avg_lat * (1.28 + 0.38 * utilization), 2)

    # Downstream pressure rises with active concurrency and throughput against shared DB/APIs
    downstream_pressure = round(min(100.0, (max_conc * (effective_rps / max(1.0, rps))) * 1.15), 1)
    if downstream_pressure >= 75:
        pressure_level = "Critical"
    elif downstream_pressure >= 50:
        pressure_level = "High"
    elif downstream_pressure >= 25:
        pressure_level = "Moderate"
    else:
        pressure_level = "Low"

    completed_invocations = max(1, total_requests - throttled)
    est_cost = compute_cost_breakdown(
        total_invocations=completed_invocations,
        avg_duration_ms=avg_lat,
        memory_mb=memory_mb,
        cost_per_gb_second=gb_rate,
        cost_per_million_invocations=inv_rate,
    )["estimated_execution_cost_usd"]
    monthly_scale = (30 * 24 * 3600) / max(1, window_sec)
    estimated_monthly_cost_usd = round(est_cost * monthly_scale, 2)

    # Cold-start risk rises with burst headroom and over-provisioning unused containers
    burst_delta = max(0, peak_needed - steady_needed)
    overprovision_penalty = 12.0 if limit > steady_needed * 2 else (6.0 if limit > peak_needed else 3.0)
    cold_start_risk_pct = round(min(95.0, max(2.0, (burst_delta / max(1, limit)) * 100.0 + overprovision_penalty)), 1)

    # Composite 0-100 efficiency score balancing throttling, latency, and downstream pressure
    throttle_penalty = min(50.0, throttle_pct * 1.4)
    latency_penalty = min(25.0, max(0.0, (p95_lat - effective_ms) / max(1.0, effective_ms)) * 22.0)
    pressure_penalty = max(0.0, downstream_pressure - 40.0) * 0.45
    efficiency_score = round(max(0.0, min(100.0, 100.0 - throttle_penalty - latency_penalty - pressure_penalty)), 1)

    if throttle_pct > 10.0:
        explanation = (
            f"{tier_label} limit ({limit}) is under-provisioned for {rps:.0f} RPS at {avg_lat:.0f}ms avg latency; "
            f"{throttle_pct:.1f}% of requests are throttled, capping throughput at {effective_rps:.1f} RPS."
        )
    elif pressure_level in ("High", "Critical"):
        explanation = (
            f"{tier_label} limit ({limit}) eliminates throttling ({throttle_pct:.1f}%) and maximizes throughput "
            f"({effective_rps:.1f} RPS), but drives {pressure_level.lower()} downstream pressure ({downstream_pressure}/100) "
            f"that can saturate connection pools."
        )
    else:
        explanation = (
            f"{tier_label} limit ({limit}) balances throughput ({effective_rps:.1f} RPS) and low contention "
            f"(P95 {p95_lat:.1f} ms) with {throttle_pct:.1f}% throttling and {pressure_level.lower()} downstream pressure."
        )

    return {
        "tier": tier_label,
        "concurrency_limit": limit,
        "max_concurrent_executions": max_conc,
        "avg_concurrency": avg_conc,
        "throttled_requests": throttled,
        "throttle_rate_pct": throttle_pct,
        "throughput_rps": effective_rps,
        "max_safe_rps": round(max_capacity_rps, 2),
        "avg_latency_ms": avg_lat,
        "p95_latency_ms": p95_lat,
        "cold_start_risk_pct": cold_start_risk_pct,
        "efficiency_score": efficiency_score,
        "downstream_pressure_score": downstream_pressure,
        "downstream_pressure_level": pressure_level,
        "estimated_cost_usd": est_cost,
        "estimated_monthly_cost_usd": estimated_monthly_cost_usd,
        "explanation": explanation,
    }


def run_concurrency_analysis(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    settings = get_or_create_settings(db)
    tiers = [
        _evaluate_tier(
            "Low",
            int(payload["low_limit"]),
            float(payload["requests_per_second"]),
            float(payload["base_processing_ms"]),
            int(payload["memory_mb"]),
            settings.cost_per_gb_second,
            settings.cost_per_million_invocations,
        ),
        _evaluate_tier(
            "Medium",
            int(payload["medium_limit"]),
            float(payload["requests_per_second"]),
            float(payload["base_processing_ms"]),
            int(payload["memory_mb"]),
            settings.cost_per_gb_second,
            settings.cost_per_million_invocations,
        ),
        _evaluate_tier(
            "High",
            int(payload["high_limit"]),
            float(payload["requests_per_second"]),
            float(payload["base_processing_ms"]),
            int(payload["memory_mb"]),
            settings.cost_per_gb_second,
            settings.cost_per_million_invocations,
        ),
    ]

    # Choose recommended tier balancing minimal throttling (<3%) and safe downstream pressure (<75)
    viable = [t for t in tiers if t["throttle_rate_pct"] <= 3.0 and t["downstream_pressure_score"] < 75.0]
    if viable:
        best = min(viable, key=lambda t: (t["p95_latency_ms"], t["downstream_pressure_score"]))
    else:
        best = min(tiers, key=lambda t: (t["throttle_rate_pct"] * 2.0 + t["downstream_pressure_score"] * 0.4))

    summary_explanation = (
        f"Recommended '{best['tier']}' concurrency ({best['concurrency_limit']}): sustains "
        f"{best['throughput_rps']:.1f} RPS with {best['throttle_rate_pct']:.1f}% throttling, "
        f"{best['p95_latency_ms']:.1f} ms P95 latency, and {best['downstream_pressure_level']} downstream pressure."
    )

    run = ConcurrencyAnalysisRun(
        workload_name=payload["workload_name"],
        requests_per_second=float(payload["requests_per_second"]),
        base_processing_ms=float(payload["base_processing_ms"]),
        memory_mb=int(payload["memory_mb"]),
        low_limit=int(payload["low_limit"]),
        medium_limit=int(payload["medium_limit"]),
        high_limit=int(payload["high_limit"]),
        results_json=json.dumps(
            {
                "tiers": tiers,
                "recommended_tier": best["tier"],
                "summary_explanation": summary_explanation,
            }
        ),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    return _serialize_concurrency_run(run)


def _serialize_concurrency_run(run: ConcurrencyAnalysisRun) -> Dict[str, Any]:
    parsed = json.loads(run.results_json)
    return {
        "id": run.id,
        "workload_name": run.workload_name,
        "requests_per_second": run.requests_per_second,
        "base_processing_ms": run.base_processing_ms,
        "memory_mb": run.memory_mb,
        "tiers": parsed["tiers"],
        "recommended_tier": parsed["recommended_tier"],
        "summary_explanation": parsed["summary_explanation"],
        "created_at": run.created_at,
    }


def list_concurrency_analyses(db: Session, limit: int = 15) -> List[Dict[str, Any]]:
    rows = (
        db.query(ConcurrencyAnalysisRun)
        .order_by(ConcurrencyAnalysisRun.created_at.desc(), ConcurrencyAnalysisRun.id.desc())
        .limit(limit)
        .all()
    )
    return [_serialize_concurrency_run(r) for r in rows]
