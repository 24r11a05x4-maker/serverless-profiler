export type PageId =
  | "overview"
  | "live-monitoring"
  | "api-analytics"
  | "user-activity"
  | "request-history"
  | "bottleneck-detection"
  | "performance"
  | "concurrency"
  | "queue"
  | "experiments"
  | "cost"
  | "alerts"
  | "settings";

export type WorkloadDataSource = "simulated_workload" | "real_user_traffic";

export type TrafficPattern = "constant" | "bursty" | "gradual_increase" | "random";

export interface TimeSeriesPoint {
  tick: number;
  label: string;
  invocations: number;
  successful: number;
  failed: number;
  throttled: number;
  avg_latency_ms: number;
  p50_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  memory_utilization_pct: number;
  concurrent_executions: number;
  throughput_rps: number;
  error_rate_pct: number;
  estimated_cost_usd: number;
}

export interface SimulationConfig {
  name: string;
  total_requests: number;
  requests_per_second: number;
  test_duration_sec: number;
  traffic_pattern: TrafficPattern;
  memory_mb: number;
  concurrency_limit: number;
  batch_size: number;
  base_processing_ms: number;
  run_async?: boolean;
}

export interface SimulationRun {
  id: number;
  name: string;
  status: string;
  total_requests: number;
  requests_per_second: number;
  test_duration_sec: number;
  traffic_pattern: TrafficPattern;
  memory_mb: number;
  concurrency_limit: number;
  batch_size: number;
  base_processing_ms: number;
  progress_pct: number;
  processed_requests: number;
  total_invocations: number;
  successful_executions: number;
  failed_executions: number;
  throttled_requests: number;
  avg_duration_ms: number;
  p50_latency_ms: number;
  p90_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  throughput_rps: number;
  avg_memory_utilization_pct: number;
  peak_concurrent_executions: number;
  avg_concurrent_executions: number;
  estimated_cost_usd: number;
  time_series: TimeSeriesPoint[];
  created_at: string;
  completed_at?: string | null;
}

export interface PerformanceSummary {
  simulation_id: number | null;
  simulation_name: string;
  total_invocations: number;
  successful_executions: number;
  failed_executions: number;
  throttled_requests: number;
  error_percentage: number;
  throttle_percentage: number;
  avg_latency_ms: number;
  p50_latency_ms: number;
  p90_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  throughput_rps: number;
  avg_memory_utilization_pct: number;
  peak_concurrent_executions: number;
  estimated_cost_usd: number;
  time_series: TimeSeriesPoint[];
  latency_histogram: { bucket: string; count: number }[];
}

export interface OverviewData {
  active_simulation: SimulationRun | null;
  kpis: PerformanceSummary;
  recent_runs: SimulationRun[];
  recent_alerts_count: number;
  experiments_count: number;
  provider_mode: string;
}

export interface InvocationLog {
  id: number;
  simulation_id: number;
  request_index: number;
  timestamp_offset_ms: number;
  duration_ms: number;
  memory_used_mb: number;
  memory_allocated_mb: number;
  status: "success" | "failed" | "throttled";
  cold_start: boolean;
  concurrent_count: number;
  traffic_pattern: string;
  error_message?: string | null;
  created_at: string;
}

export interface ConcurrencyTierResult {
  tier: string;
  concurrency_limit: number;
  max_concurrent_executions: number;
  avg_concurrency: number;
  throttled_requests: number;
  throttle_rate_pct: number;
  throughput_rps: number;
  max_safe_rps?: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  cold_start_risk_pct?: number;
  efficiency_score?: number;
  downstream_pressure_score: number;
  downstream_pressure_level: string;
  estimated_cost_usd: number;
  estimated_monthly_cost_usd?: number;
  explanation: string;
}

export interface ConcurrencyAnalysis {
  id: number;
  workload_name: string;
  requests_per_second: number;
  base_processing_ms: number;
  memory_mb: number;
  tiers: ConcurrencyTierResult[];
  recommended_tier: string;
  summary_explanation: string;
  created_at: string;
}

export interface QueueModeResult {
  mode_key: "direct" | "buffered" | "buffered_batch";
  mode_label: string;
  total_messages: number;
  processed_messages: number;
  failed_messages: number;
  dlq_messages: number;
  invocations_required: number;
  avg_queue_wait_ms: number;
  max_queue_backlog: number;
  avg_queue_backlog: number;
  effective_throughput_rps: number;
  total_drain_time_sec: number;
  estimated_cost_usd: number;
  backlog_series: {
    tick: string;
    arrived: number;
    backlog: number;
    processed: number;
    failed: number;
  }[];
  notes: string;
}

export interface QueueSimulation {
  id: number;
  name: string;
  total_messages: number;
  batch_size: number;
  processing_capacity_rps: number;
  base_processing_ms: number;
  failure_rate_pct: number;
  modes: QueueModeResult[];
  best_throughput_mode: string;
  lowest_cost_mode: string;
  lowest_latency_mode: string;
  created_at: string;
}

export interface Experiment {
  id: number;
  name: string;
  description?: string | null;
  simulation_id?: number | null;
  traffic_pattern: TrafficPattern;
  total_requests: number;
  requests_per_second: number;
  test_duration_sec: number;
  memory_mb: number;
  concurrency_limit: number;
  batch_size: number;
  base_processing_ms: number;
  avg_duration_ms: number;
  p50_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  throughput_rps: number;
  error_rate_pct: number;
  throttle_rate_pct: number;
  memory_utilization_pct: number;
  peak_concurrency: number;
  estimated_cost_usd: number;
  cost_per_1k_requests: number;
  created_at: string;
}

export interface ExperimentComparison {
  experiments: Experiment[];
  winners: Record<
    string,
    { experiment_id: number; name: string; value: number; unit: string }
  >;
  deltas: {
    experiment_id: number;
    name: string;
    p95_latency_delta_pct: number;
    throughput_delta_pct: number;
    cost_delta_pct: number;
  }[];
}

export interface CostAnalysis {
  total_invocations: number;
  avg_duration_ms: number;
  memory_mb: number;
  gb_seconds: number;
  cost_per_gb_second: number;
  cost_per_million_invocations: number;
  memory_based_cost_usd: number;
  invocation_based_cost_usd: number;
  estimated_execution_cost_usd: number;
  cost_per_1k_requests: number;
  memory_sweep: {
    memory_mb: number;
    estimated_duration_ms: number;
    execution_cost_usd: number;
    invocation_cost_usd: number;
    total_cost_usd: number;
    cost_per_1k_requests: number;
  }[];
  optimal_memory_mb: number;
  potential_savings_pct: number;
  recommendations: string[];
}

export interface RecommendationItem {
  id: string;
  category: string;
  severity: "info" | "warning" | "critical";
  issue_identified: string;
  supporting_metrics: Record<string, string | number>;
  suggested_action: string;
  expected_benefit: string;
  possible_tradeoff: string;
}

export interface RecommendationsPayload {
  simulation_id: number | null;
  simulation_name: string;
  recommendations: RecommendationItem[];
  evaluated_at: string;
}

export interface AlertLog {
  id: number;
  title: string;
  message: string;
  category: string;
  severity: "info" | "warning" | "critical";
  metric_name?: string | null;
  metric_value?: number | null;
  threshold_value?: number | null;
  acknowledged: boolean;
  source: string;
  created_at: string;
}

export interface AppSettings {
  id: number;
  default_total_requests: number;
  default_rps: number;
  default_duration_sec: number;
  default_memory_mb: number;
  default_concurrency_limit: number;
  default_batch_size: number;
  default_processing_ms: number;
  latency_p95_threshold_ms: number;
  error_rate_threshold_pct: number;
  throttle_rate_threshold_pct: number;
  queue_backlog_threshold: number;
  memory_utilization_threshold_pct: number;
  cost_per_gb_second: number;
  cost_per_million_invocations: number;
  theme_preference: "dark-navy" | "midnight-slate";
  updated_at: string;
}

// ---------- Phase 2: SmartCart Storefront & Request Monitoring ----------

export interface StoreUser {
  id: number;
  email: string;
  full_name: string;
  role: "customer" | "admin";
  user_id_hash?: string;
}

export interface StoreProduct {
  id: number;
  sku: string;
  name: string;
  category: string;
  brand: string;
  price_usd: number;
  rating: number;
  stock: number;
  image_url: string;
  description: string;
  featured: boolean;
}

export interface StoreCartItem {
  id: number;
  product_id: number;
  quantity: number;
  line_total_usd: number;
  product: StoreProduct;
}

export interface StoreCart {
  items: StoreCartItem[];
  item_count: number;
  subtotal_usd: number;
  shipping_usd: number;
  total_usd: number;
}

export interface StoreWishlistItem {
  id: number;
  product_id: number;
  created_at: string;
  product: StoreProduct;
}

export interface StoreOrder {
  id: number;
  order_number: string;
  customer_name: string;
  shipping_address: string;
  payment_method: string;
  subtotal_usd: number;
  discount_usd: number;
  shipping_usd: number;
  total_usd: number;
  status: string;
  created_at: string;
  items: {
    id: number;
    product_id: number | null;
    product_name: string;
    unit_price_usd: number;
    quantity: number;
    line_total_usd: number;
  }[];
}

export interface MonitoringSummary {
  telemetry_source: "real_user_traffic";
  metric_kind: "local_api_response_ms";
  total_requests: number;
  successful_requests: number;
  failed_requests: number;
  error_rate_pct: number;
  avg_response_ms: number;
  p50_latency_ms: number;
  p90_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  requests_per_minute: number;
  current_traffic_level: string;
  last_request_at?: string | null;
}

export interface RequestTelemetryRecord {
  id: number;
  request_id: string;
  correlation_id: string;
  user_id_hash?: string | null;
  endpoint: string;
  http_method: string;
  category: string;
  activity_name?: string | null;
  status_code: number;
  duration_ms: number;
  timestamp: string;
  completion_timestamp: string;
  success: boolean;
  telemetry_source: string;
}

export interface MonitoringEndpointMetric {
  http_method: string;
  endpoint: string;
  category: string;
  request_count: number;
  success_count: number;
  failure_count: number;
  failure_rate_pct: number;
  avg_duration_ms: number;
  p50_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  max_duration_ms: number;
}

export interface MonitoringCategoryMetric {
  category: string;
  request_count: number;
  share_pct: number;
  failure_count: number;
  failure_rate_pct: number;
  avg_duration_ms: number;
  p95_latency_ms: number;
}

export interface MonitoringAnalytics {
  telemetry_source: string;
  metric_kind: string;
  summary: MonitoringSummary;
  volume_and_latency_series: {
    bucket: string;
    requests: number;
    successful: number;
    client_errors: number;
    server_errors: number;
    avg_ms: number;
    p50_ms: number;
    p90_ms: number;
    p95_ms: number;
    p99_ms: number;
  }[];
  overall_latency: {
    avg_ms: number;
    p50_ms: number;
    p90_ms: number;
    p95_ms: number;
    p99_ms: number;
  };
  status_distribution: { group: string; count: number; color: string }[];
  top_endpoints: MonitoringEndpointMetric[];
  slow_endpoints: MonitoringEndpointMetric[];
  categories: MonitoringCategoryMetric[];
  traffic_trends: {
    peak_bucket: { bucket: string; requests: number; p95_ms: number } | null;
    low_bucket: { bucket: string; requests: number; p95_ms: number } | null;
    total_buckets: number;
  };
}

export interface UserActivityTimelineResponse {
  telemetry_source: string;
  privacy_notice: string;
  top_activities: {
    activity: string;
    category: string;
    count: number;
    avg_duration_ms: number;
    failures: number;
  }[];
  timeline: {
    id: number;
    request_id: string;
    correlation_id: string;
    user_id_hash: string;
    activity: string;
    category: string;
    http_method: string;
    endpoint: string;
    timestamp: string;
    duration_ms: number;
    status_code: number;
    success: boolean;
  }[];
}

export interface BottleneckRecommendation {
  id: string;
  severity: "info" | "warning" | "critical";
  rule: string;
  identified_problem: string;
  supporting_request_metrics: Record<string, string | number>;
  affected_endpoint: string;
  suggested_optimization: string;
  expected_benefit: string;
  possible_tradeoff: string;
  measured_vs_potential_causes: string;
}

export interface BottleneckDetectionResponse {
  telemetry_source: string;
  total_analyzed_requests: number;
  recommendations: BottleneckRecommendation[];
  evaluated_at: string;
}

export interface RealWorkloadProfile {
  telemetry_source: string;
  note: string;
  total_recorded_requests: number;
  category_counts: MonitoringCategoryMetric[];
  suggested_simulator_config: SimulationConfig;
}
