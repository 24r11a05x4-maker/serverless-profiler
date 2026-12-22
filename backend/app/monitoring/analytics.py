"""Analytics, user activity correlation, bottleneck detection, and profiler bridging for real HTTP telemetry."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models import RequestTelemetry
from app.profiler.metrics_service import compute_percentile


def _apply_filters(
    query,
    *,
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
    exclude_admin: bool = False,
):
    if exclude_admin:
        query = query.filter(RequestTelemetry.category != "Admin Operations")
    if start_time is not None:
        query = query.filter(RequestTelemetry.timestamp >= start_time)
    if end_time is not None:
        query = query.filter(RequestTelemetry.timestamp <= end_time)
    if endpoint and endpoint != "all":
        query = query.filter(RequestTelemetry.endpoint.ilike(f"%{endpoint}%"))
    if category and category != "all":
        query = query.filter(RequestTelemetry.category == category)
    if http_method and http_method != "all":
        query = query.filter(RequestTelemetry.http_method == http_method.upper())
    if status_code is not None:
        query = query.filter(RequestTelemetry.status_code == status_code)
    if success is not None:
        query = query.filter(RequestTelemetry.success.is_(success))
    if min_duration_ms is not None:
        query = query.filter(RequestTelemetry.duration_ms >= min_duration_ms)
    if max_duration_ms is not None:
        query = query.filter(RequestTelemetry.duration_ms <= max_duration_ms)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                RequestTelemetry.request_id.ilike(term),
                RequestTelemetry.correlation_id.ilike(term),
                RequestTelemetry.endpoint.ilike(term),
                RequestTelemetry.category.ilike(term),
                RequestTelemetry.activity_name.ilike(term),
            )
        )
    return query


def _traffic_level(rpm: float) -> str:
    if rpm <= 0:
        return "Idle"
    if rpm < 10:
        return "Low"
    if rpm < 35:
        return "Moderate"
    if rpm < 80:
        return "Elevated"
    return "High"


def get_monitoring_summary(
    db: Session,
    *,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    category: Optional[str] = None,
    include_admin: bool = False,
) -> Dict[str, Any]:
    query = _apply_filters(
        db.query(RequestTelemetry),
        start_time=start_time,
        end_time=end_time,
        category=category,
        exclude_admin=not include_admin,
    )
    rows = query.order_by(RequestTelemetry.timestamp.asc()).all()
    total = len(rows)
    if total == 0:
        return {
            "telemetry_source": "real_user_traffic",
            "metric_kind": "local_api_response_ms",
            "total_requests": 0,
            "successful_requests": 0,
            "failed_requests": 0,
            "error_rate_pct": 0.0,
            "avg_response_ms": 0.0,
            "p50_latency_ms": 0.0,
            "p90_latency_ms": 0.0,
            "p95_latency_ms": 0.0,
            "p99_latency_ms": 0.0,
            "requests_per_minute": 0.0,
            "current_traffic_level": "Idle",
            "last_request_at": None,
        }

    successful = sum(1 for r in rows if r.success)
    failed = total - successful
    durations = sorted(r.duration_ms for r in rows)
    avg_ms = round(sum(durations) / total, 2)

    # Calculate recent requests per minute over the last 5 minutes (or active window)
    now = datetime.now(timezone.utc)
    recent_cutoff = now - timedelta(minutes=5)
    recent_rows = [
        r
        for r in rows
        if (r.timestamp.replace(tzinfo=timezone.utc) if r.timestamp.tzinfo is None else r.timestamp)
        >= recent_cutoff
    ]
    if recent_rows:
        rpm = round(len(recent_rows) / 5.0, 2)
    else:
        first_ts = rows[0].timestamp
        last_ts = rows[-1].timestamp
        span_min = max(1.0, (last_ts - first_ts).total_seconds() / 60.0)
        rpm = round(total / span_min, 2)

    return {
        "telemetry_source": "real_user_traffic",
        "metric_kind": "local_api_response_ms",
        "total_requests": total,
        "successful_requests": successful,
        "failed_requests": failed,
        "error_rate_pct": round((failed / total) * 100.0, 2),
        "avg_response_ms": avg_ms,
        "p50_latency_ms": compute_percentile(durations, 50),
        "p90_latency_ms": compute_percentile(durations, 90),
        "p95_latency_ms": compute_percentile(durations, 95),
        "p99_latency_ms": compute_percentile(durations, 99),
        "requests_per_minute": rpm,
        "current_traffic_level": _traffic_level(rpm),
        "last_request_at": rows[-1].timestamp,
    }


def query_monitoring_requests(
    db: Session,
    *,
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
    limit: int = 50,
    offset: int = 0,
) -> Dict[str, Any]:
    query = _apply_filters(
        db.query(RequestTelemetry),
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
        exclude_admin=not include_admin,
    )
    total = query.count()
    rows = (
        query.order_by(RequestTelemetry.timestamp.desc(), RequestTelemetry.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    items = [
        {
            "id": r.id,
            "request_id": r.request_id,
            "correlation_id": r.correlation_id,
            "user_id_hash": r.user_id_hash,
            "endpoint": r.endpoint,
            "http_method": r.http_method,
            "category": r.category,
            "activity_name": r.activity_name,
            "status_code": r.status_code,
            "duration_ms": round(r.duration_ms, 2),
            "timestamp": r.timestamp,
            "completion_timestamp": r.completion_timestamp,
            "success": r.success,
            "telemetry_source": r.telemetry_source,
        }
        for r in rows
    ]
    return {"total": total, "limit": limit, "offset": offset, "items": items}


def get_endpoint_breakdown(
    db: Session,
    *,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
) -> List[Dict[str, Any]]:
    rows = _apply_filters(
        db.query(RequestTelemetry),
        start_time=start_time,
        end_time=end_time,
        exclude_admin=not include_admin,
    ).all()

    grouped: Dict[tuple, List[RequestTelemetry]] = defaultdict(list)
    for r in rows:
        grouped[(r.http_method, r.endpoint, r.category)].append(r)

    result: List[Dict[str, Any]] = []
    for (method, ep, cat), group in grouped.items():
        durations = sorted(g.duration_ms for g in group)
        count = len(group)
        failures = sum(1 for g in group if not g.success)
        result.append(
            {
                "http_method": method,
                "endpoint": ep,
                "category": cat,
                "request_count": count,
                "success_count": count - failures,
                "failure_count": failures,
                "failure_rate_pct": round((failures / count) * 100.0, 2),
                "avg_duration_ms": round(sum(durations) / count, 2),
                "p50_latency_ms": compute_percentile(durations, 50),
                "p95_latency_ms": compute_percentile(durations, 95),
                "p99_latency_ms": compute_percentile(durations, 99),
                "max_duration_ms": round(max(durations), 2),
            }
        )

    return sorted(result, key=lambda item: item["request_count"], reverse=True)


def get_category_breakdown(
    db: Session,
    *,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
) -> List[Dict[str, Any]]:
    rows = _apply_filters(
        db.query(RequestTelemetry),
        start_time=start_time,
        end_time=end_time,
        exclude_admin=not include_admin,
    ).all()
    total_all = max(1, len(rows))
    grouped: Dict[str, List[RequestTelemetry]] = defaultdict(list)
    for r in rows:
        grouped[r.category].append(r)

    out = []
    for cat, group in grouped.items():
        durations = sorted(g.duration_ms for g in group)
        failures = sum(1 for g in group if not g.success)
        count = len(group)
        out.append(
            {
                "category": cat,
                "request_count": count,
                "share_pct": round((count / total_all) * 100.0, 2),
                "failure_count": failures,
                "failure_rate_pct": round((failures / count) * 100.0, 2),
                "avg_duration_ms": round(sum(durations) / count, 2),
                "p95_latency_ms": compute_percentile(durations, 95),
            }
        )
    return sorted(out, key=lambda x: x["request_count"], reverse=True)


def get_latency_series(
    db: Session,
    *,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
) -> Dict[str, Any]:
    rows = (
        _apply_filters(
            db.query(RequestTelemetry),
            start_time=start_time,
            end_time=end_time,
            exclude_admin=not include_admin,
        )
        .order_by(RequestTelemetry.timestamp.asc())
        .all()
    )

    if not rows:
        return {"series": [], "overall": {"avg_ms": 0, "p50_ms": 0, "p90_ms": 0, "p95_ms": 0, "p99_ms": 0}}

    buckets: Dict[str, List[RequestTelemetry]] = defaultdict(list)
    for r in rows:
        ts = r.timestamp
        bucket_key = ts.strftime("%H:%M")
        buckets[bucket_key].append(r)

    series = []
    for label, group in buckets.items():
        d = sorted(g.duration_ms for g in group)
        ok = sum(1 for g in group if g.success)
        client_err = sum(1 for g in group if 400 <= g.status_code < 500)
        server_err = sum(1 for g in group if g.status_code >= 500)
        series.append(
            {
                "bucket": label,
                "requests": len(group),
                "successful": ok,
                "client_errors": client_err,
                "server_errors": server_err,
                "avg_ms": round(sum(d) / len(d), 2),
                "p50_ms": compute_percentile(d, 50),
                "p90_ms": compute_percentile(d, 90),
                "p95_ms": compute_percentile(d, 95),
                "p99_ms": compute_percentile(d, 99),
            }
        )

    all_d = sorted(r.duration_ms for r in rows)
    return {
        "series": series,
        "overall": {
            "avg_ms": round(sum(all_d) / len(all_d), 2),
            "p50_ms": compute_percentile(all_d, 50),
            "p90_ms": compute_percentile(all_d, 90),
            "p95_ms": compute_percentile(all_d, 95),
            "p99_ms": compute_percentile(all_d, 99),
        },
    }


def get_full_analytics(
    db: Session,
    *,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    include_admin: bool = False,
) -> Dict[str, Any]:
    rows = _apply_filters(
        db.query(RequestTelemetry),
        start_time=start_time,
        end_time=end_time,
        exclude_admin=not include_admin,
    ).all()

    summary = get_monitoring_summary(
        db, start_time=start_time, end_time=end_time, include_admin=include_admin
    )
    latency_data = get_latency_series(
        db, start_time=start_time, end_time=end_time, include_admin=include_admin
    )
    endpoints = get_endpoint_breakdown(
        db, start_time=start_time, end_time=end_time, include_admin=include_admin
    )
    categories = get_category_breakdown(
        db, start_time=start_time, end_time=end_time, include_admin=include_admin
    )

    ok_2xx = sum(1 for r in rows if 200 <= r.status_code < 400)
    err_4xx = sum(1 for r in rows if 400 <= r.status_code < 500)
    err_5xx = sum(1 for r in rows if r.status_code >= 500)
    status_distribution = [
        {"group": "2xx / 3xx Success", "count": ok_2xx, "color": "#34d399"},
        {"group": "4xx Client Error", "count": err_4xx, "color": "#fbbf24"},
        {"group": "5xx Server Error", "count": err_5xx, "color": "#fb7185"},
    ]

    slow_endpoints = sorted(endpoints, key=lambda e: e["p95_latency_ms"], reverse=True)[:8]

    series = latency_data["series"]
    peak_bucket = max(series, key=lambda s: s["requests"]) if series else None
    low_bucket = min(series, key=lambda s: s["requests"]) if series else None

    return {
        "telemetry_source": "real_user_traffic",
        "metric_kind": "local_api_response_ms",
        "summary": summary,
        "volume_and_latency_series": series,
        "overall_latency": latency_data["overall"],
        "status_distribution": status_distribution,
        "top_endpoints": endpoints[:10],
        "slow_endpoints": slow_endpoints,
        "categories": categories,
        "traffic_trends": {
            "peak_bucket": peak_bucket,
            "low_bucket": low_bucket,
            "total_buckets": len(series),
        },
    }


def get_user_activity_timeline(
    db: Session,
    *,
    limit: int = 80,
    user_id_hash: Optional[str] = None,
    category: Optional[str] = None,
) -> Dict[str, Any]:
    query = db.query(RequestTelemetry).filter(RequestTelemetry.category != "Admin Operations")
    if user_id_hash and user_id_hash != "all":
        query = query.filter(RequestTelemetry.user_id_hash == user_id_hash)
    if category and category != "all":
        query = query.filter(RequestTelemetry.category == category)

    rows = (
        query.order_by(RequestTelemetry.timestamp.desc(), RequestTelemetry.id.desc())
        .limit(limit)
        .all()
    )

    activity_counts: Dict[str, Dict[str, Any]] = {}
    for r in rows:
        key = r.activity_name or r.category
        if key not in activity_counts:
            activity_counts[key] = {
                "activity": key,
                "category": r.category,
                "count": 0,
                "avg_duration_ms": 0.0,
                "failures": 0,
                "_sum_ms": 0.0,
            }
        entry = activity_counts[key]
        entry["count"] += 1
        entry["_sum_ms"] += r.duration_ms
        if not r.success:
            entry["failures"] += 1

    activity_summary = []
    for entry in activity_counts.values():
        entry["avg_duration_ms"] = round(entry["_sum_ms"] / entry["count"], 2)
        del entry["_sum_ms"]
        activity_summary.append(entry)
    activity_summary.sort(key=lambda x: x["count"], reverse=True)

    timeline = [
        {
            "id": r.id,
            "request_id": r.request_id,
            "correlation_id": r.correlation_id,
            "user_id_hash": r.user_id_hash or "anonymous",
            "activity": r.activity_name or r.category,
            "category": r.category,
            "http_method": r.http_method,
            "endpoint": r.endpoint,
            "timestamp": r.timestamp,
            "duration_ms": round(r.duration_ms, 2),
            "status_code": r.status_code,
            "success": r.success,
        }
        for r in rows
    ]

    return {
        "telemetry_source": "real_user_traffic",
        "privacy_notice": "Identifiers are salted one-way SHA-256 hashes; no PII, passwords, or tokens are exposed.",
        "top_activities": activity_summary,
        "timeline": timeline,
    }


def detect_bottlenecks(db: Session) -> Dict[str, Any]:
    """Rule-based bottleneck detection using actual collected SmartCart HTTP telemetry."""
    rows = (
        db.query(RequestTelemetry)
        .filter(RequestTelemetry.category != "Admin Operations")
        .order_by(RequestTelemetry.timestamp.asc())
        .all()
    )
    if not rows:
        return {
            "telemetry_source": "real_user_traffic",
            "total_analyzed_requests": 0,
            "recommendations": [],
            "evaluated_at": datetime.now(timezone.utc),
        }

    endpoints = get_endpoint_breakdown(db, include_admin=False)
    categories = get_category_breakdown(db, include_admin=False)
    latency_series = get_latency_series(db, include_admin=False)["series"]
    recommendations: List[Dict[str, Any]] = []

    total_count = len(rows)

    # 1. Frequently accessed endpoint (>30% of traffic & >= 5 requests)
    if endpoints:
        top_ep = endpoints[0]
        share = round((top_ep["request_count"] / total_count) * 100.0, 1)
        if top_ep["request_count"] >= 5 and share >= 30.0:
            recommendations.append(
                {
                    "id": "bottleneck-hot-endpoint",
                    "severity": "info",
                    "rule": "Frequently Accessed Endpoint",
                    "identified_problem": (
                        f"Measured traffic concentration: {top_ep['http_method']} {top_ep['endpoint']} "
                        f"handles {share}% ({top_ep['request_count']}/{total_count}) of all customer requests."
                    ),
                    "supporting_request_metrics": {
                        "request_count": top_ep["request_count"],
                        "traffic_share_pct": share,
                        "avg_duration_ms": top_ep["avg_duration_ms"],
                        "p95_latency_ms": top_ep["p95_latency_ms"],
                    },
                    "affected_endpoint": f"{top_ep['http_method']} {top_ep['endpoint']}",
                    "suggested_optimization": (
                        "Add short-TTL response caching or edge cache headers for read-heavy catalog queries, "
                        "and size serverless concurrency around this endpoint's burst rate."
                    ),
                    "expected_benefit": "Reduces database read load by 40%–70% and stabilizes tail latency during spikes.",
                    "possible_tradeoff": "Cached catalog responses can briefly serve stale stock counts unless invalidated on checkout.",
                    "measured_vs_potential_causes": (
                        "Measured: high request concentration on this route. Potential cause to investigate: repeated uncached frontend polling or missing client-side memoization."
                    ),
                }
            )

    # 2. High average response time (>= 80 ms locally or >= 250 ms) -> flag slowest endpoint if elevated
    for ep in endpoints:
        if ep["request_count"] >= 2 and ep["avg_duration_ms"] >= 120.0:
            recommendations.append(
                {
                    "id": f"bottleneck-high-avg-{ep['endpoint']}",
                    "severity": "warning" if ep["avg_duration_ms"] < 300 else "critical",
                    "rule": "High Average Response Time",
                    "identified_problem": (
                        f"Measured elevated average API latency of {ep['avg_duration_ms']} ms on {ep['endpoint']}."
                    ),
                    "supporting_request_metrics": {
                        "avg_duration_ms": ep["avg_duration_ms"],
                        "p95_latency_ms": ep["p95_latency_ms"],
                        "request_count": ep["request_count"],
                    },
                    "affected_endpoint": f"{ep['http_method']} {ep['endpoint']}",
                    "suggested_optimization": "Profile SQL query plans, add composite indexes, and avoid N+1 ORM relationship loads.",
                    "expected_benefit": "Lowers average execution time and reduces serverless GB-second compute cost.",
                    "possible_tradeoff": "Additional DB indexes slightly increase write latency on inserts/updates.",
                    "measured_vs_potential_causes": (
                        "Measured: sustained high mean response time. Potential causes to investigate: unindexed table scan, synchronous lock contention, or external dependency wait."
                    ),
                }
            )
            break

    # 3. High P95 latency
    high_p95 = [ep for ep in endpoints if ep["request_count"] >= 2 and ep["p95_latency_ms"] >= 180.0]
    if high_p95:
        ep = sorted(high_p95, key=lambda x: x["p95_latency_ms"], reverse=True)[0]
        recommendations.append(
            {
                "id": "bottleneck-high-p95",
                "severity": "critical" if ep["p95_latency_ms"] >= 400.0 else "warning",
                "rule": "High P95 Tail Latency",
                "identified_problem": (
                    f"Measured P95 latency reached {ep['p95_latency_ms']} ms (P50 {ep['p50_latency_ms']} ms) on {ep['endpoint']}."
                ),
                "supporting_request_metrics": {
                    "p50_latency_ms": ep["p50_latency_ms"],
                    "p95_latency_ms": ep["p95_latency_ms"],
                    "p99_latency_ms": ep["p99_latency_ms"],
                    "max_duration_ms": ep["max_duration_ms"],
                },
                "affected_endpoint": f"{ep['http_method']} {ep['endpoint']}",
                "suggested_optimization": (
                    "Investigate tail outliers (cold starts, lock contention, or large payloads) and benchmark a higher memory/vCPU tier in Cost Optimization."
                ),
                "expected_benefit": "Tightens P95-to-P50 spread and prevents SLA violations for slowest 5% of shoppers.",
                "possible_tradeoff": "Higher memory provisioning or provisioned concurrency increases baseline cost.",
                "measured_vs_potential_causes": (
                    "Measured: wide P95-P50 latency gap. Potential causes to investigate: SQLite write lock serialization or GC/cold-start pauses."
                ),
            }
        )

    # 4. High failure rate
    failing = [ep for ep in endpoints if ep["failure_count"] > 0 and ep["failure_rate_pct"] >= 5.0]
    if failing:
        ep = sorted(failing, key=lambda x: x["failure_rate_pct"], reverse=True)[0]
        recommendations.append(
            {
                "id": "bottleneck-high-failure",
                "severity": "critical" if ep["failure_rate_pct"] >= 15.0 else "warning",
                "rule": "High Endpoint Failure Rate",
                "identified_problem": (
                    f"Measured {ep['failure_rate_pct']}% failure rate ({ep['failure_count']}/{ep['request_count']} failed) on {ep['endpoint']}."
                ),
                "supporting_request_metrics": {
                    "failure_count": ep["failure_count"],
                    "request_count": ep["request_count"],
                    "failure_rate_pct": ep["failure_rate_pct"],
                },
                "affected_endpoint": f"{ep['http_method']} {ep['endpoint']}",
                "suggested_optimization": (
                    "Inspect 4xx vs 5xx breakdown in Request History; add client-side pre-validation for stock/promo inputs and idempotent retries for 5xx."
                ),
                "expected_benefit": "Reduces failed user journeys and wasted serverless invocations.",
                "possible_tradeoff": "Aggressive client retries without backoff can amplify downstream load during outages.",
                "measured_vs_potential_causes": (
                    "Measured: elevated non-2xx responses on this route. Potential causes to investigate: user input errors (4xx like stock/promo/404) vs backend exceptions (5xx)."
                ),
            }
        )

    # 5. Traffic spike detection
    if len(latency_series) >= 2:
        counts = [s["requests"] for s in latency_series]
        avg_bucket = sum(counts) / len(counts)
        peak = max(latency_series, key=lambda s: s["requests"])
        if avg_bucket > 0 and peak["requests"] >= avg_bucket * 2.0 and peak["requests"] >= 6:
            recommendations.append(
                {
                    "id": "bottleneck-traffic-spike",
                    "severity": "warning",
                    "rule": "Traffic Spike Detected",
                    "identified_problem": (
                        f"Measured traffic burst at {peak['bucket']}: {peak['requests']} requests/min vs {avg_bucket:.1f} avg/min."
                    ),
                    "supporting_request_metrics": {
                        "peak_bucket": peak["bucket"],
                        "peak_requests": peak["requests"],
                        "avg_requests_per_bucket": round(avg_bucket, 2),
                        "peak_p95_ms": peak["p95_ms"],
                    },
                    "affected_endpoint": "Multiple storefront routes",
                    "suggested_optimization": (
                        "Model this burst profile in Concurrency Analyzer and offload non-critical post-order tasks to a buffered queue."
                    ),
                    "expected_benefit": "Prevents throttling drops during flash sales and smooths downstream DB utilization.",
                    "possible_tradeoff": "Buffered async workflows introduce eventual consistency for secondary order notifications.",
                    "measured_vs_potential_causes": (
                        "Measured: sharp spike in request volume within a 1-minute bucket. Potential causes to investigate: promotional burst, crawler traffic, or rapid user retries."
                    ),
                }
            )

    # 6. Slow Checkout operations
    checkout_cat = next((c for c in categories if c["category"] == "Checkout"), None)
    if checkout_cat and (checkout_cat["avg_duration_ms"] >= 45.0 or checkout_cat["failure_rate_pct"] > 0):
        recommendations.append(
            {
                "id": "bottleneck-checkout",
                "severity": "warning" if checkout_cat["failure_rate_pct"] < 15 else "critical",
                "rule": "Checkout Path Latency / Reliability",
                "identified_problem": (
                    f"Measured Checkout telemetry shows {checkout_cat['avg_duration_ms']} ms avg "
                    f"({checkout_cat['p95_latency_ms']} ms P95) and {checkout_cat['failure_rate_pct']}% failure rate."
                ),
                "supporting_request_metrics": checkout_cat,
                "affected_endpoint": "/api/store/checkout/*",
                "suggested_optimization": (
                    "Separate synchronous inventory reservation from asynchronous order confirmation/receipt jobs via Queue & Batching."
                ),
                "expected_benefit": "Faster checkout completion and lower risk of payment timeout abandonment.",
                "possible_tradeoff": "Requires compensating transactions if async fulfillment fails after payment authorization.",
                "measured_vs_potential_causes": (
                    "Measured: checkout latency/error telemetry. Potential causes to investigate: transactional stock-deduction locking or declined promo/payment inputs."
                ),
            }
        )

    # 7. Slow Product Search operations
    search_cat = next((c for c in categories if c["category"] == "Product Search"), None)
    if search_cat and (search_cat["avg_duration_ms"] >= 35.0 or search_cat["request_count"] >= 3):
        recommendations.append(
            {
                "id": "bottleneck-product-search",
                "severity": "info" if search_cat["p95_latency_ms"] < 100 else "warning",
                "rule": "Product Search Optimization",
                "identified_problem": (
                    f"Measured {search_cat['request_count']} Product Search requests averaging {search_cat['avg_duration_ms']} ms "
                    f"(P95 {search_cat['p95_latency_ms']} ms)."
                ),
                "supporting_request_metrics": search_cat,
                "affected_endpoint": "/api/store/products?q=...",
                "suggested_optimization": (
                    "Debounce frontend search keystrokes (250–300 ms) and add full-text indexing (SQLite FTS5) for wildcard product queries."
                ),
                "expected_benefit": "Cuts redundant search invocations by up to 60% and speeds up query execution.",
                "possible_tradeoff": "300 ms debounce adds slight perceived delay before results begin fetching.",
                "measured_vs_potential_causes": (
                    "Measured: search request volume and LIKE-query latency. Potential causes to investigate: unindexed substring scans or per-keystroke queries."
                ),
            }
        )

    return {
        "telemetry_source": "real_user_traffic",
        "total_analyzed_requests": total_count,
        "recommendations": recommendations,
        "evaluated_at": datetime.now(timezone.utc),
    }


def derive_workload_profile(db: Session) -> Dict[str, Any]:
    """Derive a historical SmartCart workload profile usable as input for future Workload Simulator runs (never replays customer requests)."""
    summary = get_monitoring_summary(db, include_admin=False)
    categories = get_category_breakdown(db, include_admin=False)
    latency = get_latency_series(db, include_admin=False)
    series = latency["series"]

    total_reqs = summary["total_requests"]
    # Infer traffic pattern from bucket variance
    inferred_pattern = "constant"
    if len(series) >= 3:
        counts = [s["requests"] for s in series]
        avg_c = sum(counts) / len(counts)
        peak_c = max(counts)
        if avg_c > 0 and peak_c >= avg_c * 1.8:
            inferred_pattern = "bursty"
        elif counts[-1] > counts[0] * 1.4:
            inferred_pattern = "gradual_increase"

    suggested_rps = max(10.0, round(max(summary["requests_per_minute"] / 60.0, 1.0) * 15.0, 1))
    suggested_processing_ms = max(40.0, round(summary["avg_response_ms"] * 3.0, 1))

    return {
        "telemetry_source": "real_user_traffic",
        "note": "Aggregated statistical profile only; real customer requests are never replayed automatically.",
        "total_recorded_requests": total_reqs,
        "category_counts": categories,
        "suggested_simulator_config": {
            "name": "SmartCart Real-Traffic Derived Profile",
            "total_requests": max(200, min(5000, total_reqs * 10)),
            "requests_per_second": suggested_rps,
            "test_duration_sec": 10,
            "traffic_pattern": inferred_pattern,
            "memory_mb": 512,
            "concurrency_limit": 25,
            "batch_size": 1,
            "base_processing_ms": suggested_processing_ms,
        },
    }
