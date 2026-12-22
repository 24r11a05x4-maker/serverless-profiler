"""Rule-based recommendation endpoints for both Simulated Workload and Real User Traffic."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.monitoring.analytics import detect_bottlenecks
from app.profiler.recommendation_service import generate_recommendations
from app.schemas import RecommendationsResponse

router = APIRouter(prefix="/api/recommendations", tags=["Recommendations"])


@router.get("", response_model=RecommendationsResponse)
def get_recommendations(
    simulation_id: Optional[int] = None,
    source: str = Query(default="simulated_workload"),
    db: Session = Depends(get_db),
):
    if source == "real_user_traffic":
        b = detect_bottlenecks(db)
        mapped = [
            {
                "id": rec["id"],
                "category": rec["rule"],
                "severity": rec["severity"],
                "issue_identified": rec["identified_problem"],
                "supporting_metrics": rec["supporting_request_metrics"],
                "suggested_action": f"[{rec['affected_endpoint']}] {rec['suggested_optimization']}",
                "expected_benefit": rec["expected_benefit"],
                "possible_tradeoff": f"{rec['possible_tradeoff']} ({rec['measured_vs_potential_causes']})",
            }
            for rec in b["recommendations"]
        ]
        return {
            "simulation_id": None,
            "simulation_name": "REAL USER TRAFFIC (SmartCart Telemetry)",
            "recommendations": mapped,
            "evaluated_at": b.get("evaluated_at") or datetime.now(timezone.utc),
        }

    return generate_recommendations(db, simulation_id=simulation_id)
