"""Overview dashboard endpoint aggregating latest simulation, KPIs, alerts, and experiments."""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import get_env_settings
from app.database import get_db
from app.models import AlertLog, Experiment
from app.profiler.simulator import list_simulations
from app.providers import get_provider_registry
from app.schemas import OverviewResponse
from .metrics import metrics_summary

router = APIRouter(prefix="/api/overview", tags=["Overview"])


@router.get("", response_model=OverviewResponse)
def get_overview(
    simulation_id: Optional[int] = None,
    source: str = Query(default="simulated_workload"),
    db: Session = Depends(get_db),
):
    env = get_env_settings()
    providers = get_provider_registry(env.provider_mode)
    kpis = metrics_summary(simulation_id=simulation_id, source=source, db=db)
    recent_runs = list_simulations(db, limit=8)
    active = (
        None
        if source == "real_user_traffic"
        else next((r for r in recent_runs if r["id"] == kpis.get("simulation_id")), recent_runs[0] if recent_runs else None)
    )
    alerts_count = db.query(AlertLog).filter(AlertLog.acknowledged.is_(False)).count()
    exp_count = db.query(Experiment).count()

    return {
        "active_simulation": active,
        "kpis": kpis,
        "recent_runs": recent_runs,
        "recent_alerts_count": alerts_count,
        "experiments_count": exp_count,
        "provider_mode": providers.mode,
    }
