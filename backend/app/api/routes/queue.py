"""Queue & Batching local SQS-like simulator endpoints."""

from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.profiler.queue_service import list_queue_simulations, run_queue_simulation
from app.schemas import QueueSimulationRequest, QueueSimulationResponse

router = APIRouter(prefix="/api/queue", tags=["Queue"])


@router.post("/simulate", response_model=QueueSimulationResponse)
def simulate_queue(payload: QueueSimulationRequest, db: Session = Depends(get_db)):
    return run_queue_simulation(db, payload.model_dump())


@router.get("/history", response_model=List[QueueSimulationResponse])
def queue_history(limit: int = 15, db: Session = Depends(get_db)):
    return list_queue_simulations(db, limit=limit)
