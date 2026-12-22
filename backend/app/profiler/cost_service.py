"""Local configurable cost calculation and memory-sizing optimization engine."""

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.services.settings_service import get_or_create_settings

MEMORY_TIERS_MB = [128, 256, 512, 1024, 1536, 2048, 3008]


def compute_cost_breakdown(
    total_invocations: int,
    avg_duration_ms: float,
    memory_mb: int,
    cost_per_gb_second: float,
    cost_per_million_invocations: float,
) -> Dict[str, float]:
    """Compute GB-second memory cost, invocation cost, total cost, and cost per 1k requests."""
    if total_invocations <= 0:
        return {
            "gb_seconds": 0.0,
            "memory_based_cost_usd": 0.0,
            "invocation_based_cost_usd": 0.0,
            "estimated_execution_cost_usd": 0.0,
            "cost_per_1k_requests": 0.0,
        }

    gb_seconds = total_invocations * (avg_duration_ms / 1000.0) * (memory_mb / 1024.0)
    memory_cost = gb_seconds * cost_per_gb_second
    invocation_cost = (total_invocations / 1_000_000.0) * cost_per_million_invocations
    total_cost = memory_cost + invocation_cost
    cost_per_1k = (total_cost / total_invocations) * 1000.0

    return {
        "gb_seconds": round(gb_seconds, 4),
        "memory_based_cost_usd": round(memory_cost, 6),
        "invocation_based_cost_usd": round(invocation_cost, 6),
        "estimated_execution_cost_usd": round(total_cost, 6),
        "cost_per_1k_requests": round(cost_per_1k, 6),
    }


def analyze_cost(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Analyze cost breakdown and evaluate memory tier trade-offs."""
    settings = get_or_create_settings(db)
    total_invocations = int(payload["total_invocations"])
    avg_duration_ms = float(payload["avg_duration_ms"])
    memory_mb = int(payload["memory_mb"])
    gb_rate = float(payload.get("cost_per_gb_second") or settings.cost_per_gb_second)
    inv_rate = float(
        payload.get("cost_per_million_invocations")
        if payload.get("cost_per_million_invocations") is not None
        else settings.cost_per_million_invocations
    )

    baseline = compute_cost_breakdown(
        total_invocations=total_invocations,
        avg_duration_ms=avg_duration_ms,
        memory_mb=memory_mb,
        cost_per_gb_second=gb_rate,
        cost_per_million_invocations=inv_rate,
    )

    sweep: List[Dict[str, Any]] = []
    for tier_mb in MEMORY_TIERS_MB:
        # Sub-linear CPU speed scaling with memory allocation, clamped to realistic bounds
        ratio = memory_mb / tier_mb
        scale_factor = max(0.38, min(2.25, ratio ** 0.42))
        est_duration = round(avg_duration_ms * scale_factor, 2)
        tier_cost = compute_cost_breakdown(
            total_invocations=total_invocations,
            avg_duration_ms=est_duration,
            memory_mb=tier_mb,
            cost_per_gb_second=gb_rate,
            cost_per_million_invocations=inv_rate,
        )
        sweep.append(
            {
                "memory_mb": tier_mb,
                "estimated_duration_ms": est_duration,
                "execution_cost_usd": tier_cost["memory_based_cost_usd"],
                "invocation_cost_usd": tier_cost["invocation_based_cost_usd"],
                "total_cost_usd": tier_cost["estimated_execution_cost_usd"],
                "cost_per_1k_requests": tier_cost["cost_per_1k_requests"],
            }
        )

    best_tier = min(sweep, key=lambda item: item["total_cost_usd"])
    current_total = baseline["estimated_execution_cost_usd"]
    savings_pct = (
        round(((current_total - best_tier["total_cost_usd"]) / current_total) * 100.0, 2)
        if current_total > 0
        else 0.0
    )

    recommendations: List[str] = []
    if best_tier["memory_mb"] != memory_mb and savings_pct >= 2.0:
        recommendations.append(
            f"Switching memory allocation from {memory_mb} MB to {best_tier['memory_mb']} MB is projected "
            f"to reduce total cost by {savings_pct:.1f}% (to ${best_tier['total_cost_usd']:.4f})."
        )
    else:
        recommendations.append(
            f"Current memory tier ({memory_mb} MB) is already within 2% of the lowest-cost tier "
            f"({best_tier['memory_mb']} MB)."
        )

    if baseline["invocation_based_cost_usd"] > baseline["memory_based_cost_usd"] * 0.65:
        recommendations.append(
            "Invocation fees account for a large share of total spend; batching multiple events per invocation "
            "can materially lower request count costs."
        )
    if avg_duration_ms > 450:
        recommendations.append(
            "High average duration increases GB-second consumption linearly; optimize hot execution paths or "
            "increase memory where CPU speedup outweighs memory price."
        )

    return {
        "total_invocations": total_invocations,
        "avg_duration_ms": round(avg_duration_ms, 2),
        "memory_mb": memory_mb,
        "gb_seconds": baseline["gb_seconds"],
        "cost_per_gb_second": gb_rate,
        "cost_per_million_invocations": inv_rate,
        "memory_based_cost_usd": baseline["memory_based_cost_usd"],
        "invocation_based_cost_usd": baseline["invocation_based_cost_usd"],
        "estimated_execution_cost_usd": baseline["estimated_execution_cost_usd"],
        "cost_per_1k_requests": baseline["cost_per_1k_requests"],
        "memory_sweep": sweep,
        "optimal_memory_mb": best_tier["memory_mb"],
        "potential_savings_pct": max(0.0, savings_pct),
        "recommendations": recommendations,
    }


def compare_experiment_costs(db: Session, experiment_ids: List[int]) -> Dict[str, Any]:
    """Compare cost metrics across saved experiments."""
    from app.models import Experiment

    experiments = db.query(Experiment).filter(Experiment.id.in_(experiment_ids)).all()
    if not experiments:
        return {"items": [], "cheapest_id": None, "most_expensive_id": None, "max_savings_pct": 0.0}

    sorted_exps = sorted(experiments, key=lambda e: e.cost_per_1k_requests)
    cheapest = sorted_exps[0]
    expensive = sorted_exps[-1]
    savings_pct = (
        round(((expensive.cost_per_1k_requests - cheapest.cost_per_1k_requests) / expensive.cost_per_1k_requests) * 100.0, 2)
        if expensive.cost_per_1k_requests > 0
        else 0.0
    )

    items = [
        {
            "id": e.id,
            "name": e.name,
            "memory_mb": e.memory_mb,
            "avg_duration_ms": e.avg_duration_ms,
            "estimated_cost_usd": e.estimated_cost_usd,
            "cost_per_1k_requests": e.cost_per_1k_requests,
            "delta_vs_cheapest_pct": round(
                ((e.cost_per_1k_requests - cheapest.cost_per_1k_requests) / cheapest.cost_per_1k_requests) * 100.0, 2
            )
            if cheapest.cost_per_1k_requests > 0
            else 0.0,
        }
        for e in experiments
    ]

    return {
        "items": items,
        "cheapest_id": cheapest.id,
        "cheapest_name": cheapest.name,
        "most_expensive_id": expensive.id,
        "most_expensive_name": expensive.name,
        "max_savings_pct": savings_pct,
    }
