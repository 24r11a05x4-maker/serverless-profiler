import React, { useEffect, useState } from "react";
import { Award, FlaskConical, Plus, Trash2 } from "lucide-react";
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
import type { Experiment, ExperimentComparison, TrafficPattern } from "../../types";

export const ExperimentsPage: React.FC = () => {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [comparison, setComparison] = useState<ExperimentComparison | null>(null);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [newExp, setNewExp] = useState({
    name: "Optimized 768MB / C45",
    description: "Custom benchmark run",
    traffic_pattern: "bursty" as TrafficPattern,
    total_requests: 600,
    requests_per_second: 60,
    test_duration_sec: 10,
    memory_mb: 768,
    concurrency_limit: 45,
    batch_size: 2,
    base_processing_ms: 145,
  });

  const loadExperiments = async () => {
    const list = await api.listExperiments();
    setExperiments(list);
    if (list.length >= 2 && selectedIds.length < 2) {
      const initial = list.slice(0, Math.min(3, list.length)).map((e) => e.id);
      setSelectedIds(initial);
      const cmp = await api.compareExperiments(initial);
      setComparison(cmp);
    }
  };

  useEffect(() => {
    loadExperiments();
  }, []);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCompare = async () => {
    if (selectedIds.length < 2) return;
    const cmp = await api.compareExperiments(selectedIds);
    setComparison(cmp);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await api.createExperiment(newExp);
      const updated = [created, ...experiments];
      setExperiments(updated);
      setShowForm(false);
      const nextIds = Array.from(new Set([created.id, ...selectedIds])).slice(0, 4);
      setSelectedIds(nextIds);
      if (nextIds.length >= 2) {
        const cmp = await api.compareExperiments(nextIds);
        setComparison(cmp);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    await api.deleteExperiment(id);
    const remaining = experiments.filter((e) => e.id !== id);
    setExperiments(remaining);
    const nextSel = selectedIds.filter((x) => x !== id);
    setSelectedIds(nextSel);
    if (nextSel.length >= 2) {
      setComparison(await api.compareExperiments(nextSel));
    } else {
      setComparison(null);
    }
  };

  const latencyThroughputChart =
    comparison?.experiments.map((e) => ({
      name: e.name,
      p95: e.p95_latency_ms,
      avg: e.avg_duration_ms,
      throughput: e.throughput_rps,
    })) || [];

  const costErrorChart =
    comparison?.experiments.map((e) => ({
      name: e.name,
      cost_per_1k: Number((e.cost_per_1k_requests * 1000).toFixed(3)), // millidollars per 1k for clear scale
      error_pct: e.error_rate_pct,
      memory_pct: e.memory_utilization_pct,
    })) || [];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-5 w-5 text-cyan-400" />
          <h2 className="text-base font-semibold text-white">
            Saved Experiments ({experiments.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCompare}
            disabled={selectedIds.length < 2}
            className="rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 transition"
          >
            Compare Selected ({selectedIds.length})
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Experiment</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="enterprise-card rounded-xl p-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">Experiment Name</label>
            <input
              type="text"
              required
              value={newExp.name}
              onChange={(e) => setNewExp({ ...newExp, name: e.target.value })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Memory (MB)</label>
            <input
              type="number"
              value={newExp.memory_mb}
              onChange={(e) => setNewExp({ ...newExp, memory_mb: Number(e.target.value) })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Concurrency Limit</label>
            <input
              type="number"
              value={newExp.concurrency_limit}
              onChange={(e) => setNewExp({ ...newExp, concurrency_limit: Number(e.target.value) })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Traffic Pattern</label>
            <select
              value={newExp.traffic_pattern}
              onChange={(e) =>
                setNewExp({ ...newExp, traffic_pattern: e.target.value as TrafficPattern })
              }
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs text-white"
            >
              <option value="constant">Constant</option>
              <option value="bursty">Bursty</option>
              <option value="gradual_increase">Gradual Increase</option>
              <option value="random">Random</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Batch Size</label>
            <input
              type="number"
              value={newExp.batch_size}
              onChange={(e) => setNewExp({ ...newExp, batch_size: Number(e.target.value) })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">RPS</label>
            <input
              type="number"
              value={newExp.requests_per_second}
              onChange={(e) =>
                setNewExp({ ...newExp, requests_per_second: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {creating ? "Running & Saving..." : "Run & Save to SQLite"}
            </button>
          </div>
        </form>
      )}

      {/* Experiments Table */}
      <div className="enterprise-card rounded-xl p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/60 text-slate-400">
              <th className="py-2.5 px-3">Compare</th>
              <th className="py-2.5 px-3">Experiment</th>
              <th className="py-2.5 px-3">Config</th>
              <th className="py-2.5 px-3">P50 / P95</th>
              <th className="py-2.5 px-3">Throughput</th>
              <th className="py-2.5 px-3">Errors / Throttle</th>
              <th className="py-2.5 px-3">Memory Util</th>
              <th className="py-2.5 px-3">Cost / 1K</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {experiments.map((exp) => {
              const checked = selectedIds.includes(exp.id);
              return (
                <tr key={exp.id} className="hover:bg-slate-800/35">
                  <td className="py-2.5 px-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(exp.id)}
                      className="rounded border-slate-600 bg-slate-900 text-cyan-500"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-white">{exp.name}</div>
                    {exp.description && (
                      <div className="text-[11px] text-slate-400">{exp.description}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-300">
                    {exp.memory_mb}MB • C{exp.concurrency_limit} • B{exp.batch_size} ({exp.traffic_pattern})
                  </td>
                  <td className="py-2.5 px-3 font-mono text-cyan-300">
                    {exp.p50_latency_ms} / {exp.p95_latency_ms} ms
                  </td>
                  <td className="py-2.5 px-3 font-mono text-emerald-300">
                    {exp.throughput_rps} RPS
                  </td>
                  <td className="py-2.5 px-3 font-mono text-amber-300">
                    {exp.error_rate_pct}% / {exp.throttle_rate_pct}%
                  </td>
                  <td className="py-2.5 px-3 font-mono text-violet-300">
                    {exp.memory_utilization_pct}%
                  </td>
                  <td className="py-2.5 px-3 font-mono text-white">
                    ${exp.cost_per_1k_requests.toFixed(5)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      onClick={() => handleDelete(exp.id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      title="Delete experiment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Best Performers & Charts */}
      {comparison && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Object.entries(comparison.winners).map(([metricKey, winner]) => (
              <div key={metricKey} className="enterprise-card rounded-xl p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  <Award className="h-3.5 w-3.5" />
                  <span>{metricKey.replace(/_/g, " ")}</span>
                </div>
                <div className="mt-1.5 text-sm font-semibold text-white truncate">
                  {winner.name}
                </div>
                <div className="mt-0.5 font-mono text-xs text-emerald-300">
                  {winner.unit === "USD" ? `$${winner.value.toFixed(5)}` : `${winner.value} ${winner.unit}`}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard title="Latency & Throughput Comparison" subtitle="P95 latency vs sustained RPS">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyThroughputChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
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
                  <Bar dataKey="p95" name="P95 Latency (ms)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="throughput" name="Throughput (RPS)" fill="#34d399" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Cost & Reliability Comparison" subtitle="Cost per 1K (millidollars), Error %, and Memory %">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costErrorChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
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
                  <Bar dataKey="cost_per_1k" name="Cost/1K ($×10⁻³)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="error_pct" name="Error Rate (%)" fill="#fb7185" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="memory_pct" name="Memory Util (%)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
};
