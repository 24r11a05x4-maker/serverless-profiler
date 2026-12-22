import React, { useEffect, useState } from "react";
import { Activity, Cpu, Filter, Gauge, Timer, XCircle } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { ChartCard } from "../../components/common/ChartCard";
import { MetricCard } from "../../components/common/MetricCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { InvocationLog, PerformanceSummary, WorkloadDataSource } from "../../types";

interface PerformancePageProps {
  selectedSimId: number | null;
}

export const PerformancePage: React.FC<PerformancePageProps> = ({ selectedSimId }) => {
  const [source, setSource] = useState<WorkloadDataSource>("real_user_traffic");
  const [summary, setSummary] = useState<PerformanceSummary | null>(null);
  const [invocations, setInvocations] = useState<InvocationLog[]>([]);
  const [totalLogs, setTotalLogs] = useState(0);
  const [statusFilter, setStatusFilter] = useState("all");
  const [patternFilter, setPatternFilter] = useState("all");
  const [minDuration, setMinDuration] = useState("");
  const [coldStartOnly, setColdStartOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sumRes, invRes] = await Promise.all([
        api.getMetricsSummary(selectedSimId, source),
        source === "simulated_workload"
          ? api.getInvocations({
              simulationId: selectedSimId,
              status: statusFilter,
              trafficPattern: patternFilter,
              minDurationMs: minDuration ? Number(minDuration) : undefined,
              coldStartOnly,
              limit: 80,
            })
          : Promise.resolve({ total: 0, items: [] as InvocationLog[] }),
      ]);
      setSummary(sumRes);
      setInvocations(invRes.items);
      setTotalLogs(invRes.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedSimId, source, statusFilter, patternFilter, minDuration, coldStartOnly]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Workload Data Source Selector (Real User Traffic vs Simulated Workload) */}
      <div className="enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
            Active Dataset Source:{" "}
            {source === "real_user_traffic"
              ? "REAL USER TRAFFIC (SmartCart Local API Response ms)"
              : "SIMULATED WORKLOAD (Serverless Simulator)"}
          </div>
          <p className="text-xs text-slate-400">
            Real user HTTP telemetry and simulated serverless workloads are analyzed separately and never mixed.
          </p>
        </div>
        <div className="flex rounded-lg border border-sky-400/20 bg-[#081228] p-1 text-xs">
          <button
            onClick={() => setSource("simulated_workload")}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              source === "simulated_workload"
                ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Simulated Workload
          </button>
          <button
            onClick={() => setSource("real_user_traffic")}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              source === "real_user_traffic"
                ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Real User Traffic (SmartCart)
          </button>
        </div>
      </div>
      {/* Percentiles & Throughput KPI Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCard
          title="Avg Latency"
          value={`${(summary?.avg_latency_ms ?? 0).toFixed(1)} ms`}
          icon={Timer}
          accent="blue"
        />
        <MetricCard
          title="P50 Latency"
          value={`${(summary?.p50_latency_ms ?? 0).toFixed(1)} ms`}
          icon={Activity}
          accent="cyan"
        />
        <MetricCard
          title="P90 Latency"
          value={`${(summary?.p90_latency_ms ?? 0).toFixed(1)} ms`}
          icon={Activity}
          accent="blue"
        />
        <MetricCard
          title="P95 / P99"
          value={`${(summary?.p95_latency_ms ?? 0).toFixed(0)} / ${(summary?.p99_latency_ms ?? 0).toFixed(0)} ms`}
          icon={Activity}
          accent="amber"
        />
        <MetricCard
          title="Error Rate"
          value={`${(summary?.error_percentage ?? 0).toFixed(2)}%`}
          subtitle={`${summary?.failed_executions ?? 0} failed / ${summary?.successful_executions ?? 0} ok`}
          icon={XCircle}
          accent="rose"
        />
        <MetricCard
          title="Throughput / Mem"
          value={`${(summary?.throughput_rps ?? 0).toFixed(1)} RPS`}
          subtitle={`Mem util ${(summary?.avg_memory_utilization_pct ?? 0).toFixed(1)}%`}
          icon={Gauge}
          accent="emerald"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Latency Distribution Histogram" subtitle="Invocation counts grouped by duration bucket">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary?.latency_histogram || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0a1328",
                  borderColor: "rgba(56, 189, 248, 0.3)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="count" name="Invocations" fill="#06b6d4" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Execution Duration & P95 Over Time" subtitle="Average vs P95 execution time">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={summary?.time_series || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0a1328",
                  borderColor: "rgba(56, 189, 248, 0.3)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Line type="monotone" dataKey="avg_latency_ms" name="Avg (ms)" stroke="#38bdf8" strokeWidth={2} />
              <Line type="monotone" dataKey="p95_latency_ms" name="P95 (ms)" stroke="#f59e0b" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Filters & Detailed Execution History */}
      <div className="enterprise-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">
              Detailed Invocation History ({totalLogs} matching logs)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              <span>Filters:</span>
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
              <option value="throttled">Throttled</option>
            </select>

            <select
              value={patternFilter}
              onChange={(e) => setPatternFilter(e.target.value)}
              className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All Patterns</option>
              <option value="constant">Constant</option>
              <option value="bursty">Bursty</option>
              <option value="gradual_increase">Gradual Increase</option>
              <option value="random">Random</option>
            </select>

            <input
              type="number"
              placeholder="Min duration (ms)"
              value={minDuration}
              onChange={(e) => setMinDuration(e.target.value)}
              className="w-36 rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={coldStartOnly}
                onChange={(e) => setColdStartOnly(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              <span>Cold Starts Only</span>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/60 text-slate-400">
                <th className="py-2.5 px-3 font-medium">Req #</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium">Duration</th>
                <th className="py-2.5 px-3 font-medium">Memory Used</th>
                <th className="py-2.5 px-3 font-medium">Cold Start</th>
                <th className="py-2.5 px-3 font-medium">Concurrency</th>
                <th className="py-2.5 px-3 font-medium">Pattern</th>
                <th className="py-2.5 px-3 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    Loading invocation logs...
                  </td>
                </tr>
              ) : invocations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    No invocation logs match your filters.
                  </td>
                </tr>
              ) : (
                invocations.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-slate-200">#{log.request_index}</td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={log.status} />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cyan-300">
                      {log.duration_ms.toFixed(1)} ms
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {log.memory_used_mb.toFixed(0)} / {log.memory_allocated_mb} MB
                    </td>
                    <td className="py-2.5 px-3">
                      {log.cold_start ? (
                        <span className="rounded bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                          COLD
                        </span>
                      ) : (
                        <span className="text-slate-500">Warm</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">{log.concurrent_count}</td>
                    <td className="py-2.5 px-3 text-slate-400">{log.traffic_pattern}</td>
                    <td className="py-2.5 px-3 text-rose-300/90 max-w-xs truncate">
                      {log.error_message || "OK"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
