import React, { useEffect, useState } from "react";
import { Gauge, Play } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { ChartCard } from "../../components/common/ChartCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import { formatCurrency, formatINR } from "../../utils/formatters";
import type { ConcurrencyAnalysis, RealWorkloadProfile } from "../../types";

interface ConcurrencyPageProps {
  initialProfile?: RealWorkloadProfile | null;
}

export const ConcurrencyPage: React.FC<ConcurrencyPageProps> = ({ initialProfile }) => {
  const [form, setForm] = useState({
    workload_name: "API Burst Stress Test",
    requests_per_second: 140,
    base_processing_ms: 175,
    memory_mb: 512,
    low_limit: 12,
    medium_limit: 35,
    high_limit: 95,
  });
  const [telemetryNote, setTelemetryNote] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<ConcurrencyAnalysis | null>(null);
  const [history, setHistory] = useState<ConcurrencyAnalysis[]>([]);
  const [running, setRunning] = useState(false);

  const loadHistory = async () => {
    const rows = await api.getConcurrencyHistory();
    setHistory(rows);
    if (rows.length > 0 && !analysis) setAnalysis(rows[0]);
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    if (initialProfile) {
      setForm((prev) => ({
        ...prev,
        workload_name: `SmartCart Live Traffic (${initialProfile.total_recorded_requests} reqs)`,
        requests_per_second: initialProfile.suggested_simulator_config.requests_per_second,
        base_processing_ms: initialProfile.suggested_simulator_config.base_processing_ms,
        memory_mb: initialProfile.suggested_simulator_config.memory_mb,
      }));
      setTelemetryNote(
        `Loaded live traffic profile from Bottleneck Detection (${initialProfile.total_recorded_requests} recorded requests). Click Run Concurrency Analysis to compare tiers.`
      );
    }
  }, [initialProfile]);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const res = await api.analyzeConcurrency(form);
      setAnalysis(res);
      setHistory((prev) => [res, ...prev]);
    } finally {
      setRunning(false);
    }
  };

  const chartData =
    analysis?.tiers.map((t) => ({
      tier: `${t.tier} (${t.concurrency_limit})`,
      throughput: t.throughput_rps,
      throttled: t.throttled_requests,
      p95: t.p95_latency_ms,
      pressure: t.downstream_pressure_score,
    })) || [];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Form */}
        <form
          onSubmit={handleRun}
          className="enterprise-card rounded-xl p-5 xl:col-span-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Concurrency Configuration</h2>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const wp = await api.getMonitoringWorkloadProfile();
                  setForm((prev) => ({
                    ...prev,
                    workload_name: "SmartCart Observed Traffic",
                    requests_per_second: wp.suggested_simulator_config.requests_per_second,
                    base_processing_ms: wp.suggested_simulator_config.base_processing_ms,
                    memory_mb: wp.suggested_simulator_config.memory_mb,
                  }));
                  setTelemetryNote(
                    `Synced ${wp.total_recorded_requests} live requests (${wp.suggested_simulator_config.requests_per_second} RPS, ${wp.suggested_simulator_config.base_processing_ms} ms avg).`
                  );
                } catch {
                  setTelemetryNote("Sign in as Admin to load live SmartCart telemetry.");
                }
              }}
              className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              Load SmartCart Telemetry
            </button>
          </div>

          {telemetryNote && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-200">
              {telemetryNote}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Workload Name</label>
            <input
              type="text"
              value={form.workload_name}
              onChange={(e) => setForm({ ...form, workload_name: e.target.value })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Target RPS</label>
              <input
                type="number"
                value={form.requests_per_second}
                onChange={(e) => setForm({ ...form, requests_per_second: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Processing (ms)</label>
              <input
                type="number"
                value={form.base_processing_ms}
                onChange={(e) => setForm({ ...form, base_processing_ms: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Memory (MB)</label>
              <select
                value={form.memory_mb}
                onChange={(e) => setForm({ ...form, memory_mb: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              >
                {[128, 256, 512, 1024, 1536, 2048].map((m) => (
                  <option key={m} value={m}>
                    {m} MB
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Low Limit</label>
              <input
                type="number"
                value={form.low_limit}
                onChange={(e) => setForm({ ...form, low_limit: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Medium Limit</label>
              <input
                type="number"
                value={form.medium_limit}
                onChange={(e) => setForm({ ...form, medium_limit: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">High Limit</label>
              <input
                type="number"
                value={form.high_limit}
                onChange={(e) => setForm({ ...form, high_limit: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={running}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? "Analyzing Tiers..." : "Compare Concurrency Tiers"}</span>
          </button>

          {history.length > 1 && (
            <div className="pt-2 border-t border-slate-800">
              <div className="text-[11px] font-medium text-slate-400 mb-2">Recent Analyses</div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {history.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setAnalysis(h)}
                    className={`w-full text-left rounded-lg px-3 py-1.5 text-xs transition ${
                      analysis?.id === h.id
                        ? "bg-cyan-500/15 text-cyan-200 border border-cyan-500/30"
                        : "bg-slate-900/50 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    #{h.id} {h.workload_name} • {h.requests_per_second} RPS
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>

        {/* Comparison Results */}
        <div className="xl:col-span-8 space-y-5">
          {analysis && (
            <>
              <div className="enterprise-card rounded-xl p-4 border-l-4 border-l-cyan-400">
                <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Recommended Tier: {analysis.recommended_tier}
                </div>
                <p className="mt-1 text-sm text-slate-200">{analysis.summary_explanation}</p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {analysis.tiers.map((t) => (
                  <div
                    key={t.tier}
                    className={`enterprise-card rounded-xl p-4 space-y-3 ${
                      t.tier === analysis.recommended_tier ? "ring-1 ring-cyan-400/50" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-sm font-semibold text-white">{t.tier}</span>
                        <span className="ml-2 font-mono text-xs text-cyan-300">
                          Limit {t.concurrency_limit}
                        </span>
                      </div>
                      <StatusBadge status={t.downstream_pressure_level} />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Max / Avg Conc</div>
                        <div className="font-mono font-semibold text-white">
                          {t.max_concurrent_executions} / {t.avg_concurrency}
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Throttled</div>
                        <div className="font-mono font-semibold text-amber-300">
                          {t.throttled_requests} ({t.throttle_rate_pct}%)
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Throughput</div>
                        <div className="font-mono font-semibold text-emerald-300">
                          {t.throughput_rps} RPS
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">P95 Latency</div>
                        <div className="font-mono font-semibold text-cyan-300">
                          {t.p95_latency_ms} ms
                        </div>
                      </div>
                      {t.max_safe_rps !== undefined && (
                        <div className="rounded bg-[#081228] p-2">
                          <div className="text-slate-400">Max Safe RPS</div>
                          <div className="font-mono font-semibold text-indigo-300">
                            {t.max_safe_rps} RPS
                          </div>
                        </div>
                      )}
                      {t.cold_start_risk_pct !== undefined && (
                        <div className="rounded bg-[#081228] p-2">
                          <div className="text-slate-400">Cold-Start Risk</div>
                          <div className="font-mono font-semibold text-amber-200">
                            {t.cold_start_risk_pct}%
                          </div>
                        </div>
                      )}
                      {t.efficiency_score !== undefined && (
                        <div className="rounded bg-[#081228] p-2">
                          <div className="text-slate-400">Efficiency Score</div>
                          <div className="font-mono font-semibold text-emerald-300">
                            {t.efficiency_score}/100
                          </div>
                        </div>
                      )}
                      {t.estimated_monthly_cost_usd !== undefined && (
                        <div className="rounded bg-[#081228] p-2">
                          <div className="text-slate-400">Est. Monthly Cost</div>
                          <div className="font-mono font-semibold text-white">
                            {formatINR(t.estimated_monthly_cost_usd)}{" "}
                            <span className="text-[10px] text-slate-400">
                              ({formatCurrency(t.estimated_monthly_cost_usd)})
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Downstream Pressure</span>
                        <span className="font-mono text-slate-200">{t.downstream_pressure_score}/100</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.downstream_pressure_score >= 75
                              ? "bg-rose-500"
                              : t.downstream_pressure_score >= 50
                              ? "bg-amber-400"
                              : "bg-cyan-400"
                          }`}
                          style={{ width: `${t.downstream_pressure_score}%` }}
                        />
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-300">{t.explanation}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <ChartCard title="Throughput vs Throttling" subtitle="Concurrency limit impact on accepted RPS">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="tier" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0a1328",
                          borderColor: "rgba(56, 189, 248, 0.3)",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar dataKey="throughput" name="Throughput (RPS)" fill="#34d399" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="throttled" name="Throttled Requests" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="P95 Latency vs Downstream Pressure" subtitle="Tail latency vs backend saturation score">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="tier" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0a1328",
                          borderColor: "rgba(56, 189, 248, 0.3)",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar dataKey="p95" name="P95 Latency (ms)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="pressure" name="Downstream Pressure" fill="#fb7185" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
