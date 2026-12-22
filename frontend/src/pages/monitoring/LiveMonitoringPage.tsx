import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  Gauge,
  Radio,
  Search,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";
import { api } from "../../services/api";
import { MetricCard } from "../../components/common/MetricCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { MonitoringSummary, RequestTelemetryRecord } from "../../types";

const CATEGORIES = [
  "all",
  "Authentication",
  "Product Browsing",
  "Product Search",
  "Product Details",
  "Cart Operations",
  "Wishlist Operations",
  "Checkout",
  "Order Management",
  "Admin Operations",
  "Other API Requests",
];

export const LiveMonitoringPage: React.FC = () => {
  const [summary, setSummary] = useState<MonitoringSummary | null>(null);
  const [records, setRecords] = useState<RequestTelemetryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [method, setMethod] = useState("all");
  const [statusCode, setStatusCode] = useState("");
  const [minDuration, setMinDuration] = useState("");
  const [endpointFilter, setEndpointFilter] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [page, setPage] = useState(0);
  const pageSize = 20;
  const [loading, setLoading] = useState(true);

  const loadLive = async () => {
    try {
      const [sum, reqs] = await Promise.all([
        api.getMonitoringSummary({ category: category !== "all" ? category : undefined }),
        api.getMonitoringRequests({
          search: search || undefined,
          category,
          httpMethod: method,
          statusCode: statusCode ? Number(statusCode) : undefined,
          minDurationMs: minDuration ? Number(minDuration) : undefined,
          endpoint: endpointFilter || undefined,
          startTime: startTime ? new Date(startTime).toISOString() : undefined,
          endTime: endTime ? new Date(endTime).toISOString() : undefined,
          includeAdmin: false,
          limit: pageSize,
          offset: page * pageSize,
        }),
      ]);
      setSummary(sum);
      setRecords(reqs.items);
      setTotal(reqs.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLive();
  }, [category, method, statusCode, minDuration, endpointFilter, startTime, endTime, search, page]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      loadLive();
    }, 3500);
    return () => window.clearInterval(timer);
  }, [autoRefresh, category, method, statusCode, minDuration, endpointFilter, startTime, endTime, search, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Live Source Header */}
      <div className="enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
            <Radio className={`h-5 w-5 ${autoRefresh ? "animate-pulse" : ""}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                REAL USER TRAFFIC — Live SmartCart Request Stream
              </h2>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                Local API Response Time (ms)
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Captured automatically by FastAPI RequestMonitoringMiddleware (excludes health &amp; /api/monitoring/* calls).
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 rounded-lg border border-sky-400/25 bg-[#0d1936] px-3 py-1.5 text-xs font-medium text-cyan-200 cursor-pointer">
          <input
            type="checkbox"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.target.checked)}
            className="rounded border-slate-600 bg-slate-900 text-cyan-500"
          />
          <span>Auto-refresh (3.5s)</span>
        </label>
      </div>

      {/* 10 Required Live KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard
          title="Total API Requests"
          value={(summary?.total_requests ?? 0).toLocaleString()}
          subtitle="Real SmartCart interactions"
          icon={Zap}
          accent="cyan"
        />
        <MetricCard
          title="Successful Requests"
          value={(summary?.successful_requests ?? 0).toLocaleString()}
          subtitle="HTTP 2xx / 3xx"
          icon={CheckCircle2}
          accent="emerald"
        />
        <MetricCard
          title="Failed Requests"
          value={(summary?.failed_requests ?? 0).toLocaleString()}
          subtitle={`${(summary?.error_rate_pct ?? 0).toFixed(2)}% error rate`}
          icon={XCircle}
          accent="rose"
        />
        <MetricCard
          title="Avg Response Time"
          value={`${(summary?.avg_response_ms ?? 0).toFixed(2)} ms`}
          subtitle="Monotonic timer mean"
          icon={Timer}
          accent="blue"
        />
        <MetricCard
          title="P50 Latency"
          value={`${(summary?.p50_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="Median API response"
          icon={Activity}
          accent="cyan"
        />
        <MetricCard
          title="P90 Latency"
          value={`${(summary?.p90_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="90th percentile"
          icon={Activity}
          accent="blue"
        />
        <MetricCard
          title="P95 Latency"
          value={`${(summary?.p95_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="95th percentile tail"
          icon={AlertTriangle}
          accent="amber"
        />
        <MetricCard
          title="P99 Latency"
          value={`${(summary?.p99_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="99th percentile tail"
          icon={AlertTriangle}
          accent="rose"
        />
        <MetricCard
          title="Requests / Minute"
          value={(summary?.requests_per_minute ?? 0).toFixed(1)}
          subtitle="5-min rolling rate"
          icon={Clock}
          accent="violet"
        />
        <MetricCard
          title="Current Traffic Level"
          value={summary?.current_traffic_level ?? "Idle"}
          subtitle="Live load classification"
          icon={Gauge}
          accent="emerald"
        />
      </div>

      {/* Filters & Live Table */}
      <div className="enterprise-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Filter className="h-4 w-4 text-cyan-400" />
            <span>Live Request Stream ({total} recorded)</span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(0);
                setSearch(e.target.value);
              }}
              placeholder="Search ID, endpoint, activity..."
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-7 text-xs">
          <select
            value={category}
            onChange={(e) => {
              setPage(0);
              setCategory(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-slate-200"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === "all" ? "All Categories" : c}
              </option>
            ))}
          </select>

          <select
            value={method}
            onChange={(e) => {
              setPage(0);
              setMethod(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-slate-200"
          >
            <option value="all">All Methods</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
          </select>

          <input
            type="text"
            placeholder="Endpoint contains..."
            value={endpointFilter}
            onChange={(e) => {
              setPage(0);
              setEndpointFilter(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-white placeholder:text-slate-500"
          />

          <input
            type="number"
            placeholder="Status (e.g. 404)"
            value={statusCode}
            onChange={(e) => {
              setPage(0);
              setStatusCode(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 font-mono text-white placeholder:text-slate-500"
          />

          <input
            type="number"
            placeholder="Min ms"
            value={minDuration}
            onChange={(e) => {
              setPage(0);
              setMinDuration(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 font-mono text-white placeholder:text-slate-500"
          />

          <input
            type="datetime-local"
            value={startTime}
            onChange={(e) => {
              setPage(0);
              setStartTime(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2 py-1.5 text-slate-200"
            title="Start date/time"
          />

          <input
            type="datetime-local"
            value={endTime}
            onChange={(e) => {
              setPage(0);
              setEndTime(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2 py-1.5 text-slate-200"
            title="End date/time"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/60 text-slate-400">
                <th className="py-2.5 px-3">Request ID</th>
                <th className="py-2.5 px-3">Endpoint</th>
                <th className="py-2.5 px-3">Method</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Duration</th>
                <th className="py-2.5 px-3">HTTP Status</th>
                <th className="py-2.5 px-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    Loading real request telemetry...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    No captured requests yet. Interact with SmartCart Storefront to generate real telemetry!
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/35">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">
                      {r.request_id.slice(0, 12)}...
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cyan-300">{r.endpoint}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-white">
                      {r.http_method}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{r.category}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                      {new Date(r.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-amber-300">
                      {r.duration_ms.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 px-3 font-mono text-white">{r.status_code}</td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={r.success ? "success" : "failed"} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs text-slate-400">
          <span>
            Page {page + 1} of {totalPages} ({total} total records)
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page + 1 >= totalPages}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
