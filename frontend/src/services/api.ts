import type {
  AlertLog,
  AppSettings,
  BottleneckDetectionResponse,
  ConcurrencyAnalysis,
  CostAnalysis,
  Experiment,
  ExperimentComparison,
  InvocationLog,
  MonitoringAnalytics,
  MonitoringSummary,
  OverviewData,
  PerformanceSummary,
  QueueSimulation,
  RealWorkloadProfile,
  RecommendationsPayload,
  RequestTelemetryRecord,
  SimulationConfig,
  SimulationRun,
  StoreCart,
  StoreOrder,
  StoreProduct,
  StoreUser,
  StoreWishlistItem,
  UserActivityTimelineResponse,
  WorkloadDataSource,
} from "../types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

const TOKEN_STORAGE_KEY = "smartcart_auth_token";
const CART_SESSION_KEY = "smartcart_session_id";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getCartSessionId(): string {
  let id = localStorage.getItem(CART_SESSION_KEY);
  if (!id) {
    id = `sc-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    localStorage.setItem(CART_SESSION_KEY, id);
  }
  return id;
}

async function request<T>(
  path: string,
  options?: RequestInit & { activity?: string; correlationId?: string }
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Cart-Session": getCartSessionId(),
    ...(options?.activity ? { "X-User-Activity": options.activity } : {}),
    ...(options?.correlationId ? { "X-Correlation-ID": options.correlationId } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options?.headers as Record<string, string>) || {}),
  };

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () =>
    request<{ status: string; phase: string; provider_mode: string; aws_connected: boolean }>(
      "/api/health"
    ),

  // ---------- Auth ----------
  login: (email: string, password: string) =>
    request<{ access_token: string; token_type: string; user: StoreUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
      activity: "User Sign-In",
    }),
  register: (email: string, full_name: string, password: string) =>
    request<{ access_token: string; token_type: string; user: StoreUser }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, full_name, password }),
      activity: "Customer Registration",
    }),
  getMe: () => request<StoreUser>("/api/auth/me", { activity: "Session Verification" }),

  // ---------- SmartCart Storefront ----------
  getCategories: () =>
    request<{ categories: string[] }>("/api/store/categories", {
      activity: "Load Store Categories",
    }),
  getProducts: (params?: {
    q?: string;
    category?: string;
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    sort?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.category && params.category !== "All") qs.set("category", params.category);
    if (params?.minPrice !== undefined) qs.set("min_price", String(params.minPrice));
    if (params?.maxPrice !== undefined) qs.set("max_price", String(params.maxPrice));
    if (params?.inStock) qs.set("in_stock", "true");
    if (params?.sort) qs.set("sort", params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const activity = params?.q
      ? `Search Products: ${params.q}`
      : params?.category && params.category !== "All"
      ? `Filter Category: ${params.category}`
      : "Browse Storefront Catalog";
    return request<{ total: number; items: StoreProduct[] }>(`/api/store/products${suffix}`, {
      activity,
    });
  },
  getProductDetail: (productId: number) =>
    request<StoreProduct>(`/api/store/products/${productId}`, {
      activity: `Open Product #${productId} Details`,
    }),
  getCart: () => request<StoreCart>("/api/store/cart", { activity: "View Shopping Cart" }),
  addToCart: (product_id: number, quantity = 1) =>
    request<StoreCart>("/api/store/cart/items", {
      method: "POST",
      body: JSON.stringify({ product_id, quantity }),
      activity: `Add Product #${product_id} to Cart`,
    }),
  updateCartItem: (itemId: number, quantity: number) =>
    request<StoreCart>(`/api/store/cart/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
      activity: `Update Cart Item #${itemId} Qty (${quantity})`,
    }),
  removeCartItem: (itemId: number) =>
    request<StoreCart>(`/api/store/cart/items/${itemId}`, {
      method: "DELETE",
      activity: `Remove Cart Item #${itemId}`,
    }),
  getWishlist: () =>
    request<{ items: StoreWishlistItem[] }>("/api/store/wishlist", {
      activity: "View Wishlist",
    }),
  addToWishlist: (product_id: number) =>
    request<{ items: StoreWishlistItem[] }>("/api/store/wishlist/items", {
      method: "POST",
      body: JSON.stringify({ product_id }),
      activity: `Add Product #${product_id} to Wishlist`,
    }),
  removeFromWishlist: (productId: number) =>
    request<{ items: StoreWishlistItem[] }>(`/api/store/wishlist/items/${productId}`, {
      method: "DELETE",
      activity: `Remove Product #${productId} from Wishlist`,
    }),
  previewCheckout: (promo_code?: string) =>
    request<
      StoreCart & {
        discount_usd: number;
        total_usd: number;
        promo_applied?: string | null;
      }
    >("/api/store/checkout/preview", {
      method: "POST",
      body: JSON.stringify({ promo_code: promo_code || null }),
      activity: promo_code ? `Start Checkout (Promo ${promo_code})` : "Start Checkout",
    }),
  placeOrder: (payload: {
    customer_name: string;
    shipping_address: string;
    payment_method: string;
    promo_code?: string;
    simulate_payment_failure?: boolean;
  }) =>
    request<StoreOrder>("/api/store/checkout/place-order", {
      method: "POST",
      body: JSON.stringify(payload),
      activity: payload.simulate_payment_failure
        ? "Place Order (Simulated Decline)"
        : "Place Order",
    }),
  getOrders: () =>
    request<{ items: StoreOrder[] }>("/api/store/orders", {
      activity: "View Order History",
    }),

  // ---------- Phase 2: Request Monitoring & Analytics (Admin Authorized) ----------
  getMonitoringSummary: (params?: { category?: string; includeAdmin?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== "all") qs.set("category", params.category);
    if (params?.includeAdmin) qs.set("include_admin", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<MonitoringSummary>(`/api/monitoring/summary${suffix}`);
  },
  getMonitoringRequests: (params?: {
    startTime?: string;
    endTime?: string;
    endpoint?: string;
    category?: string;
    httpMethod?: string;
    statusCode?: number;
    success?: string;
    minDurationMs?: number;
    maxDurationMs?: number;
    search?: string;
    includeAdmin?: boolean;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.startTime) qs.set("start_time", params.startTime);
    if (params?.endTime) qs.set("end_time", params.endTime);
    if (params?.endpoint) qs.set("endpoint", params.endpoint);
    if (params?.category && params.category !== "all") qs.set("category", params.category);
    if (params?.httpMethod && params.httpMethod !== "all") qs.set("http_method", params.httpMethod);
    if (params?.statusCode) qs.set("status_code", String(params.statusCode));
    if (params?.success === "true" || params?.success === "false")
      qs.set("success", params.success);
    if (params?.minDurationMs !== undefined) qs.set("min_duration_ms", String(params.minDurationMs));
    if (params?.maxDurationMs !== undefined) qs.set("max_duration_ms", String(params.maxDurationMs));
    if (params?.search) qs.set("search", params.search);
    if (params?.includeAdmin !== undefined) qs.set("include_admin", String(params.includeAdmin));
    qs.set("limit", String(params?.limit ?? 30));
    qs.set("offset", String(params?.offset ?? 0));
    return request<{
      total: number;
      limit: number;
      offset: number;
      items: RequestTelemetryRecord[];
    }>(`/api/monitoring/requests?${qs.toString()}`);
  },
  getMonitoringAnalytics: (includeAdmin = false) =>
    request<MonitoringAnalytics>(`/api/monitoring/analytics?include_admin=${includeAdmin}`),
  getMonitoringUserActivity: (params?: { limit?: number; category?: string }) => {
    const qs = new URLSearchParams();
    qs.set("limit", String(params?.limit ?? 80));
    if (params?.category && params.category !== "all") qs.set("category", params.category);
    return request<UserActivityTimelineResponse>(`/api/monitoring/user-activity?${qs.toString()}`);
  },
  getMonitoringRecommendations: () =>
    request<BottleneckDetectionResponse>("/api/monitoring/recommendations"),
  getMonitoringWorkloadProfile: () =>
    request<RealWorkloadProfile>("/api/monitoring/workload-profile"),

  // ---------- Profiler Overview & Real-Traffic Metrics ----------
  getOverview: (
    simulationId?: number | null,
    source: WorkloadDataSource = "real_user_traffic"
  ) => {
    const qs = new URLSearchParams();
    qs.set("source", source);
    if (simulationId && source === "simulated_workload") {
      qs.set("simulation_id", String(simulationId));
    }
    return request<OverviewData>(`/api/overview?${qs.toString()}`);
  },

  startSimulation: (config: SimulationConfig) =>
    request<SimulationRun>("/api/simulator/start", {
      method: "POST",
      body: JSON.stringify(config),
    }),
  stopSimulation: (simulationId: number) =>
    request<SimulationRun>(`/api/simulator/stop/${simulationId}`, {
      method: "POST",
    }),
  resetSimulations: () =>
    request<{ status: string; message: string }>("/api/simulator/reset", {
      method: "POST",
    }),
  getSimulationStatus: (simulationId: number) =>
    request<SimulationRun>(`/api/simulator/status/${simulationId}`),
  listSimulations: (limit = 20) =>
    request<SimulationRun[]>(`/api/simulator/runs?limit=${limit}`),

  getMetricsSummary: (
    simulationId?: number | null,
    source: WorkloadDataSource = "simulated_workload"
  ) => {
    const qs = new URLSearchParams();
    qs.set("source", source);
    if (simulationId && source === "simulated_workload")
      qs.set("simulation_id", String(simulationId));
    return request<PerformanceSummary>(`/api/metrics/summary?${qs.toString()}`);
  },
  getInvocations: (params: {
    simulationId?: number | null;
    status?: string;
    trafficPattern?: string;
    minDurationMs?: number;
    coldStartOnly?: boolean;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.simulationId) qs.set("simulation_id", String(params.simulationId));
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.trafficPattern && params.trafficPattern !== "all")
      qs.set("traffic_pattern", params.trafficPattern);
    if (params.minDurationMs !== undefined && params.minDurationMs > 0)
      qs.set("min_duration_ms", String(params.minDurationMs));
    if (params.coldStartOnly) qs.set("cold_start_only", "true");
    qs.set("limit", String(params.limit ?? 100));
    qs.set("offset", String(params.offset ?? 0));
    return request<{ total: number; items: InvocationLog[] }>(
      `/api/metrics/invocations?${qs.toString()}`
    );
  },

  analyzeConcurrency: (payload: {
    workload_name: string;
    requests_per_second: number;
    base_processing_ms: number;
    memory_mb: number;
    low_limit: number;
    medium_limit: number;
    high_limit: number;
  }) =>
    request<ConcurrencyAnalysis>("/api/concurrency/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getConcurrencyHistory: () => request<ConcurrencyAnalysis[]>("/api/concurrency/history"),

  simulateQueue: (payload: {
    name: string;
    total_messages: number;
    batch_size: number;
    processing_capacity_rps: number;
    base_processing_ms: number;
    failure_rate_pct: number;
  }) =>
    request<QueueSimulation>("/api/queue/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getQueueHistory: () => request<QueueSimulation[]>("/api/queue/history"),

  listExperiments: () => request<Experiment[]>("/api/experiments"),
  createExperiment: (payload: {
    name: string;
    description?: string;
    simulation_id?: number | null;
    traffic_pattern?: string;
    total_requests?: number;
    requests_per_second?: number;
    test_duration_sec?: number;
    memory_mb?: number;
    concurrency_limit?: number;
    batch_size?: number;
    base_processing_ms?: number;
  }) =>
    request<Experiment>("/api/experiments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  compareExperiments: (experimentIds: number[]) =>
    request<ExperimentComparison>("/api/experiments/compare", {
      method: "POST",
      body: JSON.stringify({ experiment_ids: experimentIds }),
    }),
  deleteExperiment: (id: number) =>
    request<{ status: string; id: number }>(`/api/experiments/${id}`, {
      method: "DELETE",
    }),

  analyzeCost: (payload: {
    total_invocations: number;
    avg_duration_ms: number;
    memory_mb: number;
    cost_per_gb_second?: number;
    cost_per_million_invocations?: number;
  }) =>
    request<CostAnalysis>("/api/cost/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  compareCosts: (experimentIds: number[]) =>
    request<{
      items: Array<{
        id: number;
        name: string;
        memory_mb: number;
        avg_duration_ms: number;
        estimated_cost_usd: number;
        cost_per_1k_requests: number;
        delta_vs_cheapest_pct: number;
      }>;
      cheapest_name?: string;
      most_expensive_name?: string;
      max_savings_pct: number;
    }>("/api/cost/compare", {
      method: "POST",
      body: JSON.stringify({ experiment_ids: experimentIds }),
    }),

  getRecommendations: (
    simulationId?: number | null,
    source: WorkloadDataSource = "simulated_workload"
  ) => {
    const qs = new URLSearchParams();
    qs.set("source", source);
    if (simulationId && source === "simulated_workload")
      qs.set("simulation_id", String(simulationId));
    return request<RecommendationsPayload>(`/api/recommendations?${qs.toString()}`);
  },

  getAlerts: (severity?: string, category?: string) => {
    const qs = new URLSearchParams();
    if (severity && severity !== "all") qs.set("severity", severity);
    if (category && category !== "all") qs.set("category", category);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<AlertLog[]>(`/api/alerts${suffix}`);
  },
  acknowledgeAlert: (id: number) =>
    request<AlertLog>(`/api/alerts/${id}/ack`, { method: "POST" }),
  clearAcknowledgedAlerts: () =>
    request<{ status: string; deleted: number }>("/api/alerts/acknowledged", {
      method: "DELETE",
    }),

  getSettings: () => request<AppSettings>("/api/settings"),
  updateSettings: (payload: Partial<AppSettings>) =>
    request<AppSettings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  resetData: (reseed: boolean) =>
    request<{ status: string; reseeded: boolean }>("/api/settings/reset-data", {
      method: "POST",
      body: JSON.stringify({ reseed }),
    }),
};
