import React, { useEffect, useState } from "react";
import { Layers, Play } from "lucide-react";
import {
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
import { api } from "../../services/api";
import { ChartCard } from "../../components/common/ChartCard";
import type { QueueSimulation } from "../../types";

export const QueueAnalysisPage: React.FC = () => {
  const [form, setForm] = useState({
    name: "Local SQS Batch Pipeline",
    total_messages: 1400,
    batch_size: 10,
    processing_capacity_rps: 40,
    base_processing_ms: 130,
    failure_rate_pct: 2.5,
  });

  const [result, setResult] = useState<QueueSimulation | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    api.getQueueHistory().then((rows) => {
      if (rows.length > 0) setResult(rows[0]);
    });
  }, []);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const res = await api.simulateQueue(form);
      setResult(res);
    } finally {
      setRunning(false);
    }
  };

  // Build combined backlog series across modes
  const backlogChartData = (() => {
    if (!result) return [];
    const direct = result.modes.find((m) => m.mode_key === "direct")?.backlog_series || [];
    const buffered = result.modes.find((m) => m.mode_key === "buffered")?.backlog_series || [];
    const batch = result.modes.find((m) => m.mode_key === "buffered_batch")?.backlog_series || [];
    const maxLen = Math.max(direct.length, buffered.length, batch.length);
    const merged = [];
    for (let i = 0; i < maxLen; i++) {
      merged.push({
        tick: `T${i + 1}`,
        direct: direct[i]?.backlog ?? 0,
        buffered: buffered[i]?.backlog ?? 0,
        buffered_batch: batch[i]?.backlog ?? 0,
      });
    }
    return merged;
  })();

  const modeSummaryChart =
    result?.modes.map((m) => ({
      mode: m.mode_key === "direct" ? "Direct" : m.mode_key === "buffered" ? "Buffered" : "Buffered Batch",
      wait_ms: m.avg_queue_wait_ms,
      throughput: m.effective_throughput_rps,
      failed: m.failed_messages,
      invocations: m.invocations_required,
    })) || [];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleSimulate}
          className="enterprise-card rounded-xl p-5 xl:col-span-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Local Queue &amp; Batching Simulator</h2>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const wp = await api.getMonitoringWorkloadProfile();
                  setForm((prev) => ({
                    ...prev,
                    name: "SmartCart Checkout & Order Queue",
                    total_messages: Math.max(200, wp.total_recorded_requests * 20),
                    base_processing_ms: wp.suggested_simulator_config.base_processing_ms,
                  }));
                } catch {
                  // ignore
                }
              }}
              className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              Load SmartCart Telemetry
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Simulates local SQS-style buffering and batching without AWS credentials.
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Pipeline Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Total Messages</label>
              <input
                type="number"
                min={50}
                max={50000}
                value={form.total_messages}
                onChange={(e) => setForm({ ...form, total_messages: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Batch Size</label>
              <input
                type="number"
                min={1}
                max={100}
                value={form.batch_size}
                onChange={(e) => setForm({ ...form, batch_size: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Capacity (RPS)</label>
              <input
                type="number"
                min={1}
                max={2000}
                value={form.processing_capacity_rps}
                onChange={(e) =>
                  setForm({ ...form, processing_capacity_rps: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Processing (ms)</label>
              <input
                type="number"
                min={10}
                max={5000}
                value={form.base_processing_ms}
                onChange={(e) => setForm({ ...form, base_processing_ms: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Failure Rate (%)
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={50}
              value={form.failure_rate_pct}
              onChange={(e) => setForm({ ...form, failure_rate_pct: Number(e.target.value) })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
            />
          </div>

          <button
            type="submit"
            disabled={running}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? "Simulating Queue..." : "Run Queue & Batch Comparison"}</span>
          </button>

          {result && (
            <div className="rounded-lg border border-cyan-500/25 bg-[#081228] p-3 space-y-1 text-xs">
              <div className="text-slate-400">
                Best Throughput: <span className="text-emerald-300 font-semibold">{result.best_throughput_mode}</span>
              </div>
              <div className="text-slate-400">
                Lowest Cost: <span className="text-cyan-300 font-semibold">{result.lowest_cost_mode}</span>
              </div>
              <div className="text-slate-400">
                Lowest Wait: <span className="text-blue-300 font-semibold">{result.lowest_latency_mode}</span>
              </div>
            </div>
          )}
        </form>

        <div className="xl:col-span-8 space-y-5">
          {result && (
            <>
              {/* Mode Cards A, B, C */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {result.modes.map((m) => (
                  <div key={m.mode_key} className="enterprise-card rounded-xl p-4 space-y-3">
                    <div className="text-sm font-semibold text-white">{m.mode_label}</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Processed</div>
                        <div className="font-mono font-semibold text-emerald-300">
                          {m.processed_messages}
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Failed / DLQ</div>
                        <div className="font-mono font-semibold text-rose-300">
                          {m.failed_messages}
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Max Backlog</div>
                        <div className="font-mono font-semibold text-amber-300">
                          {m.max_queue_backlog}
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Avg Wait</div>
                        <div className="font-mono font-semibold text-cyan-300">
                          {m.avg_queue_wait_ms.toFixed(0)} ms
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Invocations</div>
                        <div className="font-mono font-semibold text-white">
                          {m.invocations_required}
                        </div>
                      </div>
                      <div className="rounded bg-[#081228] p-2">
                        <div className="text-slate-400">Est. Cost</div>
                        <div className="font-mono font-semibold text-blue-300">
                          ${m.estimated_cost_usd.toFixed(5)}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">{m.notes}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <ChartCard title="Queue Backlog Depth Over Time" subtitle="Buffered vs Buffered Batch drain curve">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={backlogChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="tick" stroke="#94a3b8" fontSize={11} />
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
                      <Line type="monotone" dataKey="buffered" name="Buffered (B=1)" stroke="#f59e0b" strokeWidth={2} />
                      <Line type="monotone" dataKey="buffered_batch" name="Buffered Batch" stroke="#22d3ee" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Throughput vs Failed Messages" subtitle="Performance comparison across Modes A, B, and C">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={modeSummaryChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="mode" stroke="#94a3b8" fontSize={11} />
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
                      <Bar dataKey="failed" name="Failed Messages" fill="#fb7185" radius={[4, 4, 0, 0]} />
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
