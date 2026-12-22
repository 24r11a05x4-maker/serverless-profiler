# Architecture & AWS Readiness Guide

## Overview
The application separates **SmartCart E-Commerce** business routes from **Real-User Request Monitoring** and the **Serverless Workload & Cost-Optimization Profiler**.

### Request Telemetry Flow
1. A shopper interacts with `SmartCartStorePage` (browse, search, filter, product detail, cart, wishlist, checkout, order history).
2. `RequestMonitoringMiddleware` (`backend/app/middleware/monitoring.py`) captures monotonic timing (`time.perf_counter()`), HTTP method, endpoint, category, status code, correlation ID, and salted SHA-256 `user_id_hash`.
3. Health checks, static assets, and `/api/monitoring/*` calls are excluded from ordinary business analytics.
4. Telemetry persists to SQLite (`request_telemetry`) via `backend/app/database/session.py`.
5. `backend/app/monitoring/analytics.py` computes percentiles (P50/P90/P95/P99), endpoint breakdowns, category shares, user activity timelines, and rule-based bottleneck diagnostics.
6. The Profiler suite (`backend/app/profiler/*`) analyzes real user traffic separately from synthetic simulations (`source=real_user_traffic` vs `source=simulated_workload`).

### Future AWS Integration Interfaces (`backend/app/providers/interfaces.py`)
- `WorkloadDataProvider` -> AWS Lambda
- `MetricsDataProvider` -> Amazon CloudWatch
- `QueueProvider` -> Amazon SQS
- `ExperimentStorageProvider` -> Amazon DynamoDB
- `NotificationProvider` -> Amazon SNS & Amazon EventBridge
- `RequestTelemetryProvider` -> API Gateway / CloudWatch Logs / X-Ray
- `IAMAccessProvider` -> AWS IAM
