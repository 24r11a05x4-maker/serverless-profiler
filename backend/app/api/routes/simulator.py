"""Workload Simulator endpoints: Start, Stop, Reset, Status, Runs."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_env_settings
from app.database import get_db
from app.models import InvocationLog, SimulationRun
from app.profiler.simulator import get_simulation, list_simulations, start_simulation, stop_simulation
from app.providers import get_provider_registry
from app.schemas import SimulationConfig, SimulationRunResponse

router = APIRouter(prefix="/api/simulator", tags=["Simulator"])


@router.post("/start", response_model=SimulationRunResponse)
def start_sim(config: SimulationConfig, db: Session = Depends(get_db)):
    env = get_env_settings()
    if env.provider_mode.lower() == "aws" and env.aws_lambda_function_name:
        # Fire a real probe invocation against AWS Lambda so CloudWatch Logs/Metrics update.
        providers = get_provider_registry(env.provider_mode)
        try:
            providers.workload.execute_workload(
                db,
                {"work_units": 20000, "error_rate": 0.0, "source": "ui_simulator"},
            )
        except Exception:  # noqa: BLE001
            pass
    return start_simulation(db, config.model_dump())


@router.post("/aws-lambda-test")
def test_aws_lambda(db: Session = Depends(get_db)):
    """Invoke the configured AWS Lambda workload handler directly and return its telemetry."""
    env = get_env_settings()
    providers = get_provider_registry(env.provider_mode)
    return providers.workload.execute_workload(
        db,
        {"work_units": 20000, "error_rate": 0.0, "source": "manual_probe"},
    )


@router.post("/stop/{simulation_id}", response_model=SimulationRunResponse)
def stop_sim(simulation_id: int, db: Session = Depends(get_db)):
    res = stop_simulation(db, simulation_id)
    if not res:
        raise HTTPException(status_code=404, detail="Simulation run not found")
    return res


@router.post("/reset")
def reset_sims(db: Session = Depends(get_db)):
    running = db.query(SimulationRun).filter(SimulationRun.status == "running").all()
    for sim in running:
        stop_simulation(db, sim.id)
    db.query(InvocationLog).delete()
    db.query(SimulationRun).delete()
    db.commit()
    return {"status": "reset", "message": "All simulation runs and invocation logs cleared."}


@router.get("/status/{simulation_id}", response_model=SimulationRunResponse)
def get_sim_status(simulation_id: int, db: Session = Depends(get_db)):
    res = get_simulation(db, simulation_id)
    if not res:
        raise HTTPException(status_code=404, detail="Simulation run not found")
    return res


@router.get("/runs", response_model=List[SimulationRunResponse])
def get_sim_runs(limit: int = 20, db: Session = Depends(get_db)):
    return list_simulations(db, limit=limit)
