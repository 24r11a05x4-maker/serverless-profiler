"""Cost optimization endpoints."""

from typing import List

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.profiler.cost_service import analyze_cost, compare_experiment_costs
from app.schemas import CostAnalysisRequest, CostAnalysisResponse

router = APIRouter(prefix="/api/cost", tags=["Cost"])


class CostCompareRequest(BaseModel):
    experiment_ids: List[int] = Field(min_length=1)


@router.post("/analyze", response_model=CostAnalysisResponse)
def cost_analyze(payload: CostAnalysisRequest, db: Session = Depends(get_db)):
    return analyze_cost(db, payload.model_dump())


@router.post("/compare")
def cost_compare(payload: CostCompareRequest, db: Session = Depends(get_db)):
    return compare_experiment_costs(db, payload.experiment_ids)
