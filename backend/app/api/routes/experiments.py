"""Experiment storage and comparison endpoints."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.profiler.experiment_service import compare_experiments, create_experiment, delete_experiment, list_experiments
from app.schemas import ExperimentCompareRequest, ExperimentCompareResponse, ExperimentCreateRequest, ExperimentResponse

router = APIRouter(prefix="/api/experiments", tags=["Experiments"])


@router.get("", response_model=List[ExperimentResponse])
def get_experiments(db: Session = Depends(get_db)):
    return list_experiments(db)


@router.post("", response_model=ExperimentResponse)
def save_experiment(payload: ExperimentCreateRequest, db: Session = Depends(get_db)):
    return create_experiment(db, payload.model_dump())


@router.post("/compare", response_model=ExperimentCompareResponse)
def compare(payload: ExperimentCompareRequest, db: Session = Depends(get_db)):
    try:
        return compare_experiments(db, payload.experiment_ids)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/{experiment_id}")
def remove_experiment(experiment_id: int, db: Session = Depends(get_db)):
    if not delete_experiment(db, experiment_id):
        raise HTTPException(status_code=404, detail="Experiment not found")
    return {"status": "deleted", "id": experiment_id}
