"""Alerts and activity log endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import AlertLogResponse
from app.services.alert_service import acknowledge_alert, clear_acknowledged_alerts, list_alerts

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.get("", response_model=List[AlertLogResponse])
def get_alerts(
    severity: Optional[str] = None,
    category: Optional[str] = None,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    return list_alerts(db, severity=severity, category=category, limit=limit)


@router.post("/{alert_id}/ack", response_model=AlertLogResponse)
def ack_alert(alert_id: int, db: Session = Depends(get_db)):
    alert = acknowledge_alert(db, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    return alert


@router.delete("/acknowledged")
def clear_ack(db: Session = Depends(get_db)):
    deleted = clear_acknowledged_alerts(db)
    return {"status": "cleared", "deleted": deleted}
