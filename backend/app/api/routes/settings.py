"""Application settings and data reset endpoints."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import SettingsResponse, SettingsUpdate
from app.services.settings_service import get_or_create_settings, reset_all_data, update_settings

router = APIRouter(prefix="/api/settings", tags=["Settings"])


class ResetRequest(BaseModel):
    reseed: bool = False


@router.get("", response_model=SettingsResponse)
def get_settings(db: Session = Depends(get_db)):
    return get_or_create_settings(db)


@router.put("", response_model=SettingsResponse)
def put_settings(payload: SettingsUpdate, db: Session = Depends(get_db)):
    return update_settings(db, payload.model_dump(exclude_unset=True))


@router.post("/reset-data")
def reset_data(payload: ResetRequest, db: Session = Depends(get_db)):
    return reset_all_data(db, reseed=payload.reseed)
