"""Service for managing application settings, thresholds, cost assumptions, and data reset."""

from datetime import datetime, timezone
from typing import Any, Dict

from sqlalchemy.orm import Session

from app.models import (
    AlertLog,
    AppSettings,
    ConcurrencyAnalysisRun,
    Experiment,
    InvocationLog,
    QueueSimulationRun,
    RequestTelemetry,
    SimulationRun,
)


def get_or_create_settings(db: Session) -> AppSettings:
    settings = db.query(AppSettings).filter(AppSettings.id == 1).first()
    if not settings:
        settings = AppSettings(id=1)
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings


def update_settings(db: Session, updates: Dict[str, Any]) -> AppSettings:
    settings = get_or_create_settings(db)
    for key, value in updates.items():
        if value is not None and hasattr(settings, key):
            setattr(settings, key, value)
    settings.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(settings)
    return settings


def reset_all_data(db: Session, reseed: bool = False) -> Dict[str, Any]:
    """Delete operational telemetry and optionally re-seed baseline data."""
    db.query(InvocationLog).delete()
    db.query(Experiment).delete()
    db.query(SimulationRun).delete()
    db.query(ConcurrencyAnalysisRun).delete()
    db.query(QueueSimulationRun).delete()
    db.query(AlertLog).delete()
    db.query(RequestTelemetry).delete()
    db.commit()

    if reseed:
        from app.database.seed import seed_initial_data

        seed_initial_data(db, force=True)

    return {"status": "reset_complete", "reseeded": reseed}
