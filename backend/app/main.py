"""FastAPI application entrypoint for Adaptive Serverless Concurrency & Workload Cost-Optimization Profiler."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    alerts,
    auth,
    concurrency,
    cost,
    experiments,
    metrics,
    monitoring,
    overview,
    queue,
    recommendations,
    settings,
    simulator,
    store,
)
from app.core.config import get_env_settings
from app.database import Base, SessionLocal, engine
from app.database.seed import seed_initial_data
from app.middleware.monitoring import RequestMonitoringMiddleware
from app.providers import check_aws_connection

env_settings = get_env_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if env_settings.seed_on_startup:
        db = SessionLocal()
        try:
            seed_initial_data(db)
        finally:
            db.close()
    yield


app = FastAPI(
    title=env_settings.app_name,
    version="2.0.0",
    description="Phase 2: SmartCart E-Commerce + Real User Request Monitoring & Local Workload Profiler (AWS-independent).",
    lifespan=lifespan,
)

app.add_middleware(RequestMonitoringMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=env_settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", "X-Correlation-ID"],
)

app.include_router(auth.router)
app.include_router(store.router)
app.include_router(monitoring.router)
app.include_router(overview.router)
app.include_router(simulator.router)
app.include_router(metrics.router)
app.include_router(concurrency.router)
app.include_router(queue.router)
app.include_router(experiments.router)
app.include_router(cost.router)
app.include_router(recommendations.router)
app.include_router(alerts.router)
app.include_router(settings.router)


@app.get("/")
def root():
    return {
        "status": "ok",
        "message": "Serverless Profiler backend is running",
        "docs_url": "/docs",
    }


@app.get("/api/health")
def health_check():
    aws_status = check_aws_connection(env_settings)
    return {
        "status": "ok",
        "phase": "phase-2-smartcart-monitoring",
        "provider_mode": env_settings.provider_mode,
        "aws_connected": aws_status["connected"],
        "aws_region": env_settings.aws_region,
    }
