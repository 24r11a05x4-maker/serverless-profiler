"""Concurrency analyzer endpoints."""

from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.profiler.concurrency_service import list_concurrency_analyses, run_concurrency_analysis
from app.schemas import ConcurrencyAnalysisRequest, ConcurrencyAnalysisResponse

router = APIRouter(prefix="/api/concurrency", tags=["Concurrency"])


@router.post("/analyze", response_model=ConcurrencyAnalysisResponse)
def analyze_concurrency(payload: ConcurrencyAnalysisRequest, db: Session = Depends(get_db)):
    return run_concurrency_analysis(db, payload.model_dump())


@router.get("/history", response_model=List[ConcurrencyAnalysisResponse])
def concurrency_history(limit: int = 15, db: Session = Depends(get_db)):
    return list_concurrency_analyses(db, limit=limit)
