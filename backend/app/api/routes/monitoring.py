"""Admin-authorized Request Monitoring, Analytics, User Activity, and Bottleneck Detection APIs."""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies.auth import require_admin
from app.database import get_db
from app.models import StoreUser
from app.monitoring.analytics import (
    detect_bottlenecks,
    derive_workload_profile,
    get_category_breakdown,
    get_endpoint_breakdown,
    get_full_analytics,
    get_latency_series,
    get_monitoring_summary,
    get_user_activity_timeline,
    query_monitoring_requests,
)

router = APIRouter(prefix="/api/monitoring", tags=["Request Monitoring"])


@router.get("/summary")
def monitoring_summary(
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    category: Optional[str] = None,
    include_admin: bool = False,
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return get_monitoring_summary(
        db,
        start_time=start_time,
        end_time=end_time,
        category=category,
        include_admin=include_admin,
    )


@router.get("/requests")
def monitoring_requests(
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    endpoint: Optional[str] = None,
    category: Optional[str] = None,
    http_method: Optional[str] = None,
    status_code: Optional[int] = None,
    success: Optional[bool] = None,
    min_duration_ms: Optional[float] = None,
    max_duration_ms: Optional[float] = None,
    search: Optional[str] = None,
    include_admin: bool = True,
    limit: int = Query(default=50, ge=1, le=250),
    offset: int = Query(default=0, ge=0),
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return query_monitoring_requests(
        db,
        start_time=start_time,
        end_time=end_time,
        endpoint=endpoint,
        category=category,
        http_method=http_method,
        status_code=status_code,
        success=success,
        min_duration_ms=min_duration_ms,
        max_duration_ms=max_duration_ms,
        search=search,
        include_admin=include_admin,
        limit=limit,
        offset=offset,
    )


@router.get("/analytics")
def monitoring_analytics(
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return get_full_analytics(
        db,
        start_time=start_time,
        end_time=end_time,
        include_admin=include_admin,
    )


@router.get("/endpoints")
def monitoring_endpoints(
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return {
        "telemetry_source": "real_user_traffic",
        "items": get_endpoint_breakdown(
            db,
            start_time=start_time,
            end_time=end_time,
            include_admin=include_admin,
        ),
    }


@router.get("/latency")
def monitoring_latency(
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return {
        "telemetry_source": "real_user_traffic",
        "metric_kind": "local_api_response_ms",
        **get_latency_series(
            db,
            start_time=start_time,
            end_time=end_time,
            include_admin=include_admin,
        ),
    }


@router.get("/categories")
def monitoring_categories(
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return {
        "telemetry_source": "real_user_traffic",
        "items": get_category_breakdown(
            db,
            start_time=start_time,
            end_time=end_time,
            include_admin=include_admin,
        ),
    }


@router.get("/user-activity")
def monitoring_user_activity(
    limit: int = Query(default=80, ge=1, le=300),
    user_id_hash: Optional[str] = None,
    category: Optional[str] = None,
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return get_user_activity_timeline(
        db,
        limit=limit,
        user_id_hash=user_id_hash,
        category=category,
    )


@router.get("/recommendations")
def monitoring_recommendations(
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return detect_bottlenecks(db)


@router.get("/workload-profile")
def monitoring_workload_profile(
    _admin: StoreUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return derive_workload_profile(db)
