"""SQLAlchemy ORM models for serverless simulation and optimization profiling."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    status = Column(String(32), nullable=False, default="running", index=True)

    total_requests = Column(Integer, nullable=False)
    requests_per_second = Column(Float, nullable=False)
    test_duration_sec = Column(Integer, nullable=False)
    traffic_pattern = Column(String(40), nullable=False)
    memory_mb = Column(Integer, nullable=False)
    concurrency_limit = Column(Integer, nullable=False)
    batch_size = Column(Integer, nullable=False, default=1)
    base_processing_ms = Column(Float, nullable=False)

    progress_pct = Column(Float, nullable=False, default=0.0)
    processed_requests = Column(Integer, nullable=False, default=0)

    total_invocations = Column(Integer, nullable=False, default=0)
    successful_executions = Column(Integer, nullable=False, default=0)
    failed_executions = Column(Integer, nullable=False, default=0)
    throttled_requests = Column(Integer, nullable=False, default=0)
    avg_duration_ms = Column(Float, nullable=False, default=0.0)
    p50_latency_ms = Column(Float, nullable=False, default=0.0)
    p90_latency_ms = Column(Float, nullable=False, default=0.0)
    p95_latency_ms = Column(Float, nullable=False, default=0.0)
    p99_latency_ms = Column(Float, nullable=False, default=0.0)
    throughput_rps = Column(Float, nullable=False, default=0.0)
    avg_memory_utilization_pct = Column(Float, nullable=False, default=0.0)
    peak_concurrent_executions = Column(Integer, nullable=False, default=0)
    avg_concurrent_executions = Column(Float, nullable=False, default=0.0)
    estimated_cost_usd = Column(Float, nullable=False, default=0.0)

    time_series_json = Column(Text, nullable=False, default="[]")

    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    invocations = relationship(
        "InvocationLog",
        back_populates="simulation",
        cascade="all, delete-orphan",
    )


class InvocationLog(Base):
    __tablename__ = "invocation_logs"

    id = Column(Integer, primary_key=True, index=True)
    simulation_id = Column(Integer, ForeignKey("simulation_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    request_index = Column(Integer, nullable=False)
    timestamp_offset_ms = Column(Float, nullable=False)
    duration_ms = Column(Float, nullable=False)
    memory_used_mb = Column(Float, nullable=False)
    memory_allocated_mb = Column(Integer, nullable=False)
    status = Column(String(24), nullable=False, index=True)
    cold_start = Column(Boolean, nullable=False, default=False)
    concurrent_count = Column(Integer, nullable=False, default=1)
    traffic_pattern = Column(String(40), nullable=False)
    error_message = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    simulation = relationship("SimulationRun", back_populates="invocations")


class Experiment(Base):
    __tablename__ = "experiments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    simulation_id = Column(Integer, ForeignKey("simulation_runs.id", ondelete="SET NULL"), nullable=True)

    traffic_pattern = Column(String(40), nullable=False)
    total_requests = Column(Integer, nullable=False)
    requests_per_second = Column(Float, nullable=False)
    test_duration_sec = Column(Integer, nullable=False)
    memory_mb = Column(Integer, nullable=False)
    concurrency_limit = Column(Integer, nullable=False)
    batch_size = Column(Integer, nullable=False, default=1)
    base_processing_ms = Column(Float, nullable=False)

    avg_duration_ms = Column(Float, nullable=False)
    p50_latency_ms = Column(Float, nullable=False)
    p95_latency_ms = Column(Float, nullable=False)
    p99_latency_ms = Column(Float, nullable=False)
    throughput_rps = Column(Float, nullable=False)
    error_rate_pct = Column(Float, nullable=False)
    throttle_rate_pct = Column(Float, nullable=False)
    memory_utilization_pct = Column(Float, nullable=False)
    peak_concurrency = Column(Integer, nullable=False)
    estimated_cost_usd = Column(Float, nullable=False)
    cost_per_1k_requests = Column(Float, nullable=False)

    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ConcurrencyAnalysisRun(Base):
    __tablename__ = "concurrency_analyses"

    id = Column(Integer, primary_key=True, index=True)
    workload_name = Column(String(120), nullable=False)
    requests_per_second = Column(Float, nullable=False)
    base_processing_ms = Column(Float, nullable=False)
    memory_mb = Column(Integer, nullable=False)
    low_limit = Column(Integer, nullable=False)
    medium_limit = Column(Integer, nullable=False)
    high_limit = Column(Integer, nullable=False)
    results_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class QueueSimulationRun(Base):
    __tablename__ = "queue_simulations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    total_messages = Column(Integer, nullable=False)
    batch_size = Column(Integer, nullable=False)
    processing_capacity_rps = Column(Float, nullable=False)
    base_processing_ms = Column(Float, nullable=False)
    failure_rate_pct = Column(Float, nullable=False)
    results_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AlertLog(Base):
    __tablename__ = "alert_logs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    category = Column(String(40), nullable=False, index=True)
    severity = Column(String(20), nullable=False, index=True)
    metric_name = Column(String(64), nullable=True)
    metric_value = Column(Float, nullable=True)
    threshold_value = Column(Float, nullable=True)
    acknowledged = Column(Boolean, nullable=False, default=False)
    source = Column(String(80), nullable=False, default="local-profiler")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AppSettings(Base):
    __tablename__ = "app_settings"

    id = Column(Integer, primary_key=True, default=1)
    default_total_requests = Column(Integer, nullable=False, default=600)
    default_rps = Column(Float, nullable=False, default=60.0)
    default_duration_sec = Column(Integer, nullable=False, default=10)
    default_memory_mb = Column(Integer, nullable=False, default=512)
    default_concurrency_limit = Column(Integer, nullable=False, default=25)
    default_batch_size = Column(Integer, nullable=False, default=1)
    default_processing_ms = Column(Float, nullable=False, default=140.0)

    latency_p95_threshold_ms = Column(Float, nullable=False, default=400.0)
    error_rate_threshold_pct = Column(Float, nullable=False, default=3.0)
    throttle_rate_threshold_pct = Column(Float, nullable=False, default=5.0)
    queue_backlog_threshold = Column(Integer, nullable=False, default=150)
    memory_utilization_threshold_pct = Column(Float, nullable=False, default=85.0)

    cost_per_gb_second = Column(Float, nullable=False, default=0.0000166667)
    cost_per_million_invocations = Column(Float, nullable=False, default=0.20)

    theme_preference = Column(String(32), nullable=False, default="dark-navy")
    updated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
