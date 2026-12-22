import React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Gauge,
  Layers,
  Radar,
  Radio,
  ShoppingBag,
  Timer,
  TrendingUp,
  XCircle,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "../../components/common/ChartCard";
import { MetricCard } from "../../components/common/MetricCard";
import type { OverviewData, PageId } from "../../types";

interface OverviewPageProps {
  data: OverviewData | null;
  loading: boolean;
  onNavigate: (page: PageId) => void;
  onOpenStore: () => void;
}

const tooltipStyle = {
  backgroundColor: "#0a1022",
  borderColor: "rgba(56, 189, 248, 0.3)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "#e2e8f0",
};

export const OverviewPage: React.FC<OverviewPageProps> = ({
  data,
  loading,
  onNavigate,
  onOpenStore,
}) => {
  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-slate-800/40 border border-slate-700/40" />
        ))}
      </div>
    );
  }

  const kpis = data?.kpis;
  const series = kpis?.time_series || [];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Banner */}
      <div className="enterprise-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-400/30 text-emerald-300">
            <Radio className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-white">
                {kpis?.simulation_name || "REAL USER TRAFFIC (SmartCart Live Telemetry)"}
              </h2>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                Real HTTP Requests
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              All metrics below are computed directly from live SmartCart customer interactions—no synthetic simulation required.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenStore}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-500/15 hover:brightness-110 transition"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Generate Traffic in SmartCart</span>
          </button>
          <button
            onClick={() => onNavigate("bottleneck-detection")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-white/10 transition"
          >
            <Radar className="h-3.5 w-3.5" />
            <span>Bottleneck Detection</span>
          </button>
        </div>
      </div>

      {/* KPI Cards driven by real SmartCart requests */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          title="Total SmartCart Requests"
          value={(kpis?.total_invocations ?? 0).toLocaleString()}
          subtitle="Captured HTTP API calls"
          icon={Zap}
          accent="cyan"
        />
        <MetricCard
          title="Successful Requests"
          value={(kpis?.successful_executions ?? 0).toLocaleString()}
          subtitle="HTTP 2xx / 3xx"
          icon={CheckCircle2}
          accent="emerald"
        />
        <MetricCard
          title="Failed Requests"
          value={(kpis?.failed_executions ?? 0).toLocaleString()}
          subtitle={`${(kpis?.error_percentage ?? 0).toFixed(2)}% error rate`}
          icon={XCircle}
          accent="rose"
        />
        <MetricCard
          title="Avg Response Time"
          value={`${(kpis?.avg_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="Local API monotonic timer"
          icon={Timer}
          accent="blue"
        />
        <MetricCard
          title="P50 Latency"
          value={`${(kpis?.p50_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="Median response"
          icon={Activity}
          accent="cyan"
        />
        <MetricCard
          title="P90 Latency"
          value={`${(kpis?.p90_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="90th percentile"
          icon={Activity}
          accent="blue"
        />
        <MetricCard
          title="P95 Latency"
          value={`${(kpis?.p95_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="95th percentile tail"
          icon={TrendingUp}
          accent="amber"
        />
        <MetricCard
          title="P99 Latency"
          value={`${(kpis?.p99_latency_ms ?? 0).toFixed(2)} ms`}
          subtitle="Worst 1% tail"
          icon={AlertTriangle}
          accent="rose"
        />
        <MetricCard
          title="Observed Throughput"
          value={`${(kpis?.throughput_rps ?? 0).toFixed(2)} RPS`}
          subtitle={`Peak concurrency ~${kpis?.peak_concurrent_executions ?? 0}`}
          icon={Gauge}
          accent="emerald"
        />
        <MetricCard
          title="Projected Compute Cost"
          value={`$${(kpis?.estimated_cost_usd ?? 0).toFixed(6)}`}
          subtitle="Based on real durations + pricing rules"
          icon={DollarSign}
          accent="violet"
        />
      </div>

      {/* Charts */}
      {series.length === 0 ? (
        <div className="enterprise-card rounded-2xl p-10 text-center space-y-3">
          <Layers className="mx-auto h-9 w-9 text-cyan-400" />
          <h3 className="text-base font-semibold text-white">No SmartCart Requests Recorded Yet</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Open the SmartCart Storefront, browse products, search, add to cart, or place an order to see real telemetry populate these charts automatically.
          </p>
          <button
            onClick={onOpenStore}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Open SmartCart Storefront
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <ChartCard title="SmartCart Request Volume" subtitle="Successful vs failed HTTP calls per minute">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Area type="monotone" dataKey="successful" name="Successful" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.2} />
                <Area type="monotone" dataKey="failed" name="Failed" stroke="#fb7185" fill="#fb7185" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Response Latency Percentiles (ms)" subtitle="P50, P95, and P99 API response time">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line type="monotone" dataKey="p50_latency_ms" name="P50 (ms)" stroke="#38bdf8" strokeWidth={2} />
                <Line type="monotone" dataKey="p95_latency_ms" name="P95 (ms)" stroke="#f59e0b" strokeWidth={2} />
                <Line type="monotone" dataKey="p99_latency_ms" name="P99 (ms)" stroke="#fb7185" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Error Rate Trend (%)" subtitle="Percentage of 4xx/5xx SmartCart responses">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="error_rate_pct" name="Error Rate %" fill="#fb7185" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Projected Serverless Cost (USD)" subtitle="Estimated spend computed from real request durations">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `$${Number(v).toFixed(5)}`} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `$${Number(v).toFixed(7)}`} />
                <Area type="monotone" dataKey="estimated_cost_usd" name="Cost (USD)" stroke="#818cf8" fill="#818cf8" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}
    </div>
  );
};
