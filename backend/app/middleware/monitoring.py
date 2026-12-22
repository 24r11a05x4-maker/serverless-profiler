"""Centralized FastAPI Request Monitoring Middleware for SmartCart & Profiler APIs."""

import re
import time
import uuid
from datetime import datetime, timezone
from typing import Optional, Tuple

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.database import SessionLocal
from app.models import RequestTelemetry
from app.services.auth_service import extract_user_hash_from_headers

EXCLUDED_PREFIXES = (
    "/api/health",
    "/api/monitoring",
    "/docs",
    "/openapi.json",
    "/redoc",
    "/static",
    "/assets",
)
EXCLUDED_EXACT = {"/", "/favicon.ico"}


def classify_request(method: str, path: str, query_string: str) -> Tuple[str, str]:
    """Classify an API request into the 10 canonical categories and infer a default activity label."""
    p = path.lower()
    m = method.upper()
    qs = query_string.lower()

    if p.startswith("/api/auth"):
        if "register" in p:
            return "Authentication", "Customer Registration"
        if "login" in p:
            return "Authentication", "User Sign-In"
        return "Authentication", "Session Verification"

    if p.startswith("/api/store/products"):
        # /api/store/products/{id} vs /api/store/products?q=... vs /api/store/products
        if re.match(r"^/api/store/products/\d+$", p):
            return "Product Details", "Open Product Details"
        if "q=" in qs and not qs.endswith("q="):
            return "Product Search", "Search Products"
        if any(k in qs for k in ("category=", "min_price=", "max_price=", "in_stock=", "sort=")):
            return "Product Browsing", "Filter & Browse Catalog"
        return "Product Browsing", "Browse Product Catalog"

    if p.startswith("/api/store/categories"):
        return "Product Browsing", "Load Store Categories"

    if p.startswith("/api/store/search"):
        return "Product Search", "Search Products"

    if p.startswith("/api/store/cart"):
        if m == "POST":
            return "Cart Operations", "Add Item to Cart"
        if m == "PATCH":
            return "Cart Operations", "Update Cart Quantity"
        if m == "DELETE":
            return "Cart Operations", "Remove Item from Cart"
        return "Cart Operations", "View Shopping Cart"

    if p.startswith("/api/store/wishlist"):
        if m == "POST":
            return "Wishlist Operations", "Add Item to Wishlist"
        if m == "DELETE":
            return "Wishlist Operations", "Remove Item from Wishlist"
        return "Wishlist Operations", "View Wishlist"

    if p.startswith("/api/store/checkout"):
        if "place-order" in p:
            return "Checkout", "Place Order"
        return "Checkout", "Start Checkout"

    if p.startswith("/api/store/orders"):
        if re.match(r"^/api/store/orders/[^/]+$", p):
            return "Order Management", "View Order Details"
        return "Order Management", "View Order History"

    if any(
        p.startswith(prefix)
        for prefix in (
            "/api/overview",
            "/api/simulator",
            "/api/metrics",
            "/api/concurrency",
            "/api/queue",
            "/api/experiments",
            "/api/cost",
            "/api/recommendations",
            "/api/alerts",
            "/api/settings",
            "/api/store/admin",
        )
    ):
        return "Admin Operations", f"Admin {m} {path}"

    return "Other API Requests", f"{m} {path}"


def _normalize_endpoint(path: str) -> str:
    """Keep endpoint grouping clean (preserve path while avoiding query strings)."""
    return path[:200]


class RequestMonitoringMiddleware(BaseHTTPMiddleware):
    """Automatically intercepts API calls, measures duration via monotonic timer, and stores safe telemetry."""

    async def dispatch(self, request: Request, call_next) -> Response:
        path = request.url.path
        method = request.method.upper()

        if (
            method == "OPTIONS"
            or path in EXCLUDED_EXACT
            or any(path.startswith(prefix) for prefix in EXCLUDED_PREFIXES)
            or not path.startswith("/api/")
        ):
            return await call_next(request)

        request_id = str(uuid.uuid4())
        correlation_id = request.headers.get("X-Correlation-ID") or str(uuid.uuid4())
        explicit_activity = request.headers.get("X-User-Activity")
        user_id_hash = extract_user_hash_from_headers(
            authorization=request.headers.get("Authorization"),
            cart_session=request.headers.get("X-Cart-Session"),
        )

        started_at = datetime.now(timezone.utc)
        t0 = time.perf_counter()
        status_code = 500

        try:
            response = await call_next(request)
            status_code = response.status_code
        except Exception:
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
            completed_at = datetime.now(timezone.utc)
            self._persist_telemetry(
                request_id=request_id,
                correlation_id=correlation_id,
                user_id_hash=user_id_hash,
                endpoint=_normalize_endpoint(path),
                http_method=method,
                query_string=request.url.query or "",
                explicit_activity=explicit_activity,
                status_code=500,
                duration_ms=elapsed_ms,
                timestamp=started_at,
                completion_timestamp=completed_at,
            )
            raise

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        completed_at = datetime.now(timezone.utc)

        response.headers["X-Request-ID"] = request_id
        response.headers["X-Correlation-ID"] = correlation_id

        self._persist_telemetry(
            request_id=request_id,
            correlation_id=correlation_id,
            user_id_hash=user_id_hash,
            endpoint=_normalize_endpoint(path),
            http_method=method,
            query_string=request.url.query or "",
            explicit_activity=explicit_activity,
            status_code=status_code,
            duration_ms=elapsed_ms,
            timestamp=started_at,
            completion_timestamp=completed_at,
        )
        return response

    @staticmethod
    def _persist_telemetry(
        *,
        request_id: str,
        correlation_id: str,
        user_id_hash: Optional[str],
        endpoint: str,
        http_method: str,
        query_string: str,
        explicit_activity: Optional[str],
        status_code: int,
        duration_ms: float,
        timestamp: datetime,
        completion_timestamp: datetime,
    ) -> None:
        """Store telemetry safely; failures here never disrupt normal storefront requests."""
        db = None
        try:
            category, inferred_activity = classify_request(http_method, endpoint, query_string)
            activity = (explicit_activity or inferred_activity)[:120]
            db = SessionLocal()
            record = RequestTelemetry(
                request_id=request_id,
                correlation_id=correlation_id[:64],
                user_id_hash=user_id_hash,
                endpoint=endpoint,
                http_method=http_method,
                category=category,
                activity_name=activity,
                status_code=status_code,
                duration_ms=duration_ms,
                timestamp=timestamp,
                completion_timestamp=completion_timestamp,
                success=200 <= status_code < 400,
                telemetry_source="real_user_traffic",
            )
            db.add(record)
            db.commit()
        except Exception:
            if db is not None:
                try:
                    db.rollback()
                except Exception:
                    pass
        finally:
            if db is not None:
                try:
                    db.close()
                except Exception:
                    pass
