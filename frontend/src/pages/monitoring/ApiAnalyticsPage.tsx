import React, { useEffect, useState } from "react";
import { BarChart3, RefreshCw } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { ChartCard } from "../../components/common/ChartCard";
import type { MonitoringAnalytics } from "../../types";

const COLORS = ["#22d3ee", "#3b82f6", "#34d399", "#f59e0b", "#a78bfa", "#fb7185", "#f97316", "#14b8a6"];

const tooltipStyle = {
  backgroundColor: "#0a1328",
  borderColor: "rgba(56, 189, 248, 0.3)",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#e2e8f0",
};

export const ApiAnalyticsPage: React.FC = () => {
  const [data, setData] = useState<MonitoringAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMonitoringAnalytics(false);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return <div className="text-xs text-slate-400">Loading API Performance Analytics...</div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              API Performance Analytics — REAL USER TRAFFIC
            </h2>
            <p className="text-xs text-slate-400">
              Computed strictly from stored RequestTelemetry ({data?.summary.total_requests ?? 0} real SmartCart requests).
            </p>
          </div>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/25 bg-[#0d1936] px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/15"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Analytics</span>
        </button>
      </div>

      {/* G. Traffic Trends Banner */}
      {data?.traffic_trends && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="enterprise-card rounded-xl p-4">
            <div className="text-[11px] text-slate-400">Peak Traffic Window</div>
            <div className="mt-1 font-mono text-lg font-semibold text-cyan-300">
              {data.traffic_trends.peak_bucket
                ? `${data.traffic_trends.peak_bucket.bucket} (${data.traffic_trends.peak_bucket.requests} reqs)`
                : "No traffic yet"}
            </div>
          </div>
          <div className="enterprise-card rounded-xl p-4">
            <div className="text-[11px] text-slate-400">Low Traffic Window</div>
            <div className="mt-1 font-mono text-lg font-semibold text-emerald-300">
              {data.traffic_trends.low_bucket
                ? `${data.traffic_trends.low_bucket.bucket} (${data.traffic_trends.low_bucket.requests} reqs)`
                : "No traffic yet"}
            </div>
          </div>
          <div className="enterprise-card rounded-xl p-4">
            <div className="text-[11px] text-slate-400">Overall Response Percentiles</div>
            <div className="mt-1 font-mono text-xs text-white">
              Avg {data.overall_latency.avg_ms}ms • P50 {data.overall_latency.p50_ms}ms • P95{" "}
              <span className="text-amber-300">{data.overall_latency.p95_ms}ms</span> • P99{" "}
              <span className="text-rose-300">{data.overall_latency.p99_ms}ms</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* A. Request Volume */}
        <ChartCard title="A. Request Volume Over Time" subtitle="Actual SmartCart API requests per minute bucket">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.volume_and_latency_series || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Area type="monotone" dataKey="requests" name="Total Requests" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.22} />
              <Area type="monotone" dataKey="successful" name="Successful" stroke="#34d399" fill="#34d399" fillOpacity={0.15} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* B. Response Time */}
        <ChartCard title="B. Response Time (Avg / P50 / P90 / P95 / P99)" subtitle="Local API response duration in milliseconds">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data?.volume_and_latency_series || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Line type="monotone" dataKey="avg_ms" name="Avg ms" stroke="#38bdf8" strokeWidth={2} />
              <Line type="monotone" dataKey="p50_ms" name="P50 ms" stroke="#34d399" strokeWidth={2} />
              <Line type="monotone" dataKey="p90_ms" name="P90 ms" stroke="#a78bfa" strokeWidth={1.5} />
              <Line type="monotone" dataKey="p95_ms" name="P95 ms" stroke="#f59e0b" strokeWidth={2} />
              <Line type="monotone" dataKey="p99_ms" name="P99 ms" stroke="#fb7185" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* C. HTTP Status Distribution */}
        <ChartCard title="C. HTTP Status Distribution" subtitle="2xx/3xx Success vs 4xx Client Error vs 5xx Server Error">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.status_distribution || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="group" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" name="Requests" radius={[6, 6, 0, 0]}>
                {(data?.status_distribution || []).map((entry, idx) => (
                  <Cell key={idx} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* F. Request Category Distribution */}
        <ChartCard title="F. Request Category Distribution" subtitle="Traffic share across SmartCart operations">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data?.categories || []}
                dataKey="request_count"
                nameKey="category"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label={({ category, share_pct }) => `${category} (${share_pct}%)`}
              >
                {(data?.categories || []).map((_, idx) => (
                  <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* D. Endpoint Analysis */}
        <ChartCard title="D. Frequently Accessed Endpoints" subtitle="Top API routes by total request count">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.top_endpoints || []} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis type="number" stroke="#94a3b8" fontSize={11} />
              <YAxis type="category" dataKey="endpoint" width={160} stroke="#94a3b8" fontSize={10} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="request_count" name="Requests" fill="#38bdf8" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* E. Slow API Analysis */}
        <ChartCard title="E. Slow API Analysis (P95 & Avg ms)" subtitle="Endpoints with highest response latency">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.slow_endpoints || []} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis type="number" stroke="#94a3b8" fontSize={11} />
              <YAxis type="category" dataKey="endpoint" width={160} stroke="#94a3b8" fontSize={10} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar dataKey="avg_duration_ms" name="Avg ms" fill="#22d3ee" radius={[0, 4, 4, 0]} />
              <Bar dataKey="p95_latency_ms" name="P95 ms" fill="#f59e0b" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
};
