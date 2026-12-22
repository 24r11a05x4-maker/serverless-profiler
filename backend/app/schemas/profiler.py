"""Pydantic v2 request and response schemas."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


TrafficPattern = Literal["constant", "bursty", "gradual_increase", "random"]


# ---------- Simulation ----------

class SimulationConfig(BaseModel):
    name: str = Field(default="Workload Simulation", min_length=2, max_length=120)
    total_requests: int = Field(default=600, ge=10, le=20000)
    requests_per_second: float = Field(default=60.0, ge=1.0, le=5000.0)
    test_duration_sec: int = Field(default=10, ge=2, le=120)
    traffic_pattern: TrafficPattern = "bursty"
    memory_mb: int = Field(default=512, ge=128, le=10240)
    concurrency_limit: int = Field(default=25, ge=1, le=2000)
    batch_size: int = Field(default=1, ge=1, le=100)
    base_processing_ms: float = Field(default=140.0, ge=10.0, le=10000.0)
    run_async: bool = False


class TimeSeriesPoint(BaseModel):
    tick: int
    label: str
    invocations: int
    successful: int
    failed: int
    throttled: int
    avg_latency_ms: float
    p50_latency_ms: float
    p95_latency_ms: float
    p99_latency_ms: float
    memory_utilization_pct: float
    concurrent_executions: int
    throughput_rps: float
    error_rate_pct: float
    estimated_cost_usd: float


class SimulationRunResponse(BaseModel):
    id: int
    name: str
    status: str
    total_requests: int
    requests_per_second: float
    test_duration_sec: int
    traffic_pattern: str
    memory_mb: int
    concurrency_limit: int
    batch_size: int
    base_processing_ms: float
    progress_pct: float
    processed_requests: int
    total_invocations: int
    successful_executions: int
    failed_executions: int
    throttled_requests: int
    avg_duration_ms: float
    p50_latency_ms: float
    p90_latency_ms: float
    p95_latency_ms: float
    p99_latency_ms: float
    throughput_rps: float
    avg_memory_utilization_pct: float
    peak_concurrent_executions: int
    avg_concurrent_executions: float
    estimated_cost_usd: float
    time_series: List[TimeSeriesPoint] = []
    created_at: datetime
    completed_at: Optional[datetime] = None


# ---------- Performance & Invocations ----------

class InvocationLogResponse(BaseModel):
    id: int
    simulation_id: int
    request_index: int
    timestamp_offset_ms: float
    duration_ms: float
    memory_used_mb: float
    memory_allocated_mb: int
    status: str
    cold_start: bool
    concurrent_count: int
    traffic_pattern: str
    error_message: Optional[str] = None
    created_at: datetime


class PerformanceSummaryResponse(BaseModel):
    simulation_id: Optional[int] = None
    simulation_name: str
    total_invocations: int
    successful_executions: int
    failed_executions: int
    throttled_requests: int
    error_percentage: float
    throttle_percentage: float
    avg_latency_ms: float
    p50_latency_ms: float
    p90_latency_ms: float
    p95_latency_ms: float
    p99_latency_ms: float
    throughput_rps: float
    avg_memory_utilization_pct: float
    peak_concurrent_executions: int
    estimated_cost_usd: float
    time_series: List[TimeSeriesPoint]
    latency_histogram: List[Dict[str, Any]]


class OverviewResponse(BaseModel):
    active_simulation: Optional[SimulationRunResponse] = None
    kpis: PerformanceSummaryResponse
    recent_runs: List[SimulationRunResponse]
    recent_alerts_count: int
    experiments_count: int
    provider_mode: str


# ---------- Concurrency Analyzer ----------

class ConcurrencyAnalysisRequest(BaseModel):
    workload_name: str = Field(default="API Gateway Burst Profile", min_length=2, max_length=120)
    requests_per_second: float = Field(default=120.0, ge=5.0, le=5000.0)
    base_processing_ms: float = Field(default=180.0, ge=10.0, le=5000.0)
    memory_mb: int = Field(default=512, ge=128, le=10240)
    low_limit: int = Field(default=10, ge=1, le=500)
    medium_limit: int = Field(default=35, ge=2, le=1000)
    high_limit: int = Field(default=100, ge=5, le=2000)


class ConcurrencyTierResult(BaseModel):
    tier: str
    concurrency_limit: int
    max_concurrent_executions: int
    avg_concurrency: float
    throttled_requests: int
    throttle_rate_pct: float
    throughput_rps: float
    avg_latency_ms: float
    p95_latency_ms: float
    downstream_pressure_score: float
    downstream_pressure_level: str
    estimated_cost_usd: float
    explanation: str


class ConcurrencyAnalysisResponse(BaseModel):
    id: int
    workload_name: str
    requests_per_second: float
    base_processing_ms: float
    memory_mb: int
    tiers: List[ConcurrencyTierResult]
    recommended_tier: str
    summary_explanation: str
    created_at: datetime


# ---------- Queue & Batching Simulator ----------

class QueueSimulationRequest(BaseModel):
    name: str = Field(default="Event Ingestion Pipeline", min_length=2, max_length=120)
    total_messages: int = Field(default=1200, ge=50, le=50000)
    batch_size: int = Field(default=10, ge=1, le=100)
    processing_capacity_rps: float = Field(default=45.0, ge=1.0, le=2000.0)
    base_processing_ms: float = Field(default=120.0, ge=10.0, le=5000.0)
    failure_rate_pct: float = Field(default=2.0, ge=0.0, le=50.0)


class QueueModeResult(BaseModel):
    mode_key: str  # direct, buffered, buffered_batch
    mode_label: str
    total_messages: int
    processed_messages: int
    failed_messages: int
    dlq_messages: int
    invocations_required: int
    avg_queue_wait_ms: float
    max_queue_backlog: int
    avg_queue_backlog: float
    effective_throughput_rps: float
    total_drain_time_sec: float
    estimated_cost_usd: float
    backlog_series: List[Dict[str, Any]]
    notes: str


class QueueSimulationResponse(BaseModel):
    id: int
    name: str
    total_messages: int
    batch_size: int
    processing_capacity_rps: float
    base_processing_ms: float
    failure_rate_pct: float
    modes: List[QueueModeResult]
    best_throughput_mode: str
    lowest_cost_mode: str
    lowest_latency_mode: str
    created_at: datetime


# ---------- Experiments ----------

class ExperimentCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: Optional[str] = None
    simulation_id: Optional[int] = None
    traffic_pattern: TrafficPattern = "bursty"
    total_requests: int = Field(default=600, ge=10, le=20000)
    requests_per_second: float = Field(default=60.0, ge=1.0, le=5000.0)
    test_duration_sec: int = Field(default=10, ge=2, le=120)
    memory_mb: int = Field(default=512, ge=128, le=10240)
    concurrency_limit: int = Field(default=25, ge=1, le=2000)
    batch_size: int = Field(default=1, ge=1, le=100)
    base_processing_ms: float = Field(default=140.0, ge=10.0, le=10000.0)


class ExperimentResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    simulation_id: Optional[int] = None
    traffic_pattern: str
    total_requests: int
    requests_per_second: float
    test_duration_sec: int
    memory_mb: int
    concurrency_limit: int
    batch_size: int
    base_processing_ms: float
    avg_duration_ms: float
    p50_latency_ms: float
    p95_latency_ms: float
    p99_latency_ms: float
    throughput_rps: float
    error_rate_pct: float
    throttle_rate_pct: float
    memory_utilization_pct: float
    peak_concurrency: int
    estimated_cost_usd: float
    cost_per_1k_requests: float
    created_at: datetime


class ExperimentCompareRequest(BaseModel):
    experiment_ids: List[int] = Field(min_length=2)


class ExperimentCompareResponse(BaseModel):
    experiments: List[ExperimentResponse]
    winners: Dict[str, Dict[str, Any]]
    deltas: List[Dict[str, Any]]


# ---------- Cost Optimization ----------

class CostAnalysisRequest(BaseModel):
    total_invocations: int = Field(default=100000, ge=1, le=100000000)
    avg_duration_ms: float = Field(default=180.0, ge=1.0, le=60000.0)
    memory_mb: int = Field(default=512, ge=128, le=10240)
    cost_per_gb_second: Optional[float] = Field(default=None, gt=0)
    cost_per_million_invocations: Optional[float] = Field(default=None, ge=0)
    simulation_id: Optional[int] = None


class MemorySweepPoint(BaseModel):
    memory_mb: int
    estimated_duration_ms: float
    execution_cost_usd: float
    invocation_cost_usd: float
    total_cost_usd: float
    cost_per_1k_requests: float


class CostAnalysisResponse(BaseModel):
    total_invocations: int
    avg_duration_ms: float
    memory_mb: int
    gb_seconds: float
    cost_per_gb_second: float
    cost_per_million_invocations: float
    memory_based_cost_usd: float
    invocation_based_cost_usd: float
    estimated_execution_cost_usd: float
    cost_per_1k_requests: float
    memory_sweep: List[MemorySweepPoint]
    optimal_memory_mb: int
    potential_savings_pct: float
    recommendations: List[str]


# ---------- Recommendations ----------

class RecommendationItem(BaseModel):
    id: str
    category: str
    severity: Literal["info", "warning", "critical"]
    issue_identified: str
    supporting_metrics: Dict[str, Any]
    suggested_action: str
    expected_benefit: str
    possible_tradeoff: str


class RecommendationsResponse(BaseModel):
    simulation_id: Optional[int] = None
    simulation_name: str
    recommendations: List[RecommendationItem]
    evaluated_at: datetime


# ---------- Alerts & Logs ----------

class AlertLogResponse(BaseModel):
    id: int
    title: str
    message: str
    category: str
    severity: str
    metric_name: Optional[str] = None
    metric_value: Optional[float] = None
    threshold_value: Optional[float] = None
    acknowledged: bool
    source: str
    created_at: datetime


# ---------- Settings ----------

class SettingsUpdate(BaseModel):
    default_total_requests: Optional[int] = Field(default=None, ge=10, le=20000)
    default_rps: Optional[float] = Field(default=None, ge=1.0, le=5000.0)
    default_duration_sec: Optional[int] = Field(default=None, ge=2, le=120)
    default_memory_mb: Optional[int] = Field(default=None, ge=128, le=10240)
    default_concurrency_limit: Optional[int] = Field(default=None, ge=1, le=2000)
    default_batch_size: Optional[int] = Field(default=None, ge=1, le=100)
    default_processing_ms: Optional[float] = Field(default=None, ge=10.0, le=10000.0)
    latency_p95_threshold_ms: Optional[float] = Field(default=None, ge=10.0, le=10000.0)
    error_rate_threshold_pct: Optional[float] = Field(default=None, ge=0.1, le=100.0)
    throttle_rate_threshold_pct: Optional[float] = Field(default=None, ge=0.1, le=100.0)
    queue_backlog_threshold: Optional[int] = Field(default=None, ge=1, le=50000)
    memory_utilization_threshold_pct: Optional[float] = Field(default=None, ge=10.0, le=100.0)
    cost_per_gb_second: Optional[float] = Field(default=None, gt=0)
    cost_per_million_invocations: Optional[float] = Field(default=None, ge=0)
    theme_preference: Optional[Literal["dark-navy", "midnight-slate"]] = None


class SettingsResponse(BaseModel):
    id: int
    default_total_requests: int
    default_rps: float
    default_duration_sec: int
    default_memory_mb: int
    default_concurrency_limit: int
    default_batch_size: int
    default_processing_ms: float
    latency_p95_threshold_ms: float
    error_rate_threshold_pct: float
    throttle_rate_threshold_pct: float
    queue_backlog_threshold: int
    memory_utilization_threshold_pct: float
    cost_per_gb_second: float
    cost_per_million_invocations: float
    theme_preference: str
    updated_at: datetime
