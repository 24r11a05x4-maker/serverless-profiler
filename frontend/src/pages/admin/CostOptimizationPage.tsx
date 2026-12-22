import React, { useEffect, useState } from "react";
import { Calculator, DollarSign, TrendingDown } from "lucide-react";
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { ChartCard } from "../../components/common/ChartCard";
import { MetricCard } from "../../components/common/MetricCard";
import type { AppSettings, CostAnalysis, Experiment } from "../../types";

interface CostOptimizationPageProps {
  settings: AppSettings | null;
}

export const CostOptimizationPage: React.FC<CostOptimizationPageProps> = ({ settings }) => {
  const [form, setForm] = useState({
    total_invocations: 250000,
    avg_duration_ms: 190,
    memory_mb: 1024,
    cost_per_gb_second: settings?.cost_per_gb_second ?? 0.0000166667,
    cost_per_million_invocations: settings?.cost_per_million_invocations ?? 0.2,
  });

  const [analysis, setAnalysis] = useState<CostAnalysis | null>(null);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [expCostCompare, setExpCostCompare] = useState<{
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
    max_savings_pct: number;
  } | null>(null);

  const runAnalysis = async (payload = form) => {
    const res = await api.analyzeCost(payload);
    setAnalysis(res);
  };

  useEffect(() => {
    runAnalysis();
    api.listExperiments().then(async (exps) => {
      setExperiments(exps);
      if (exps.length > 0) {
        const cmp = await api.compareCosts(exps.map((e) => e.id));
        setExpCostCompare(cmp);
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAnalysis(form);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Pricing Assumptions Form */}
        <form
          onSubmit={handleSubmit}
          className="enterprise-card rounded-xl p-5 xl:col-span-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Local Cost Model Inputs</h2>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const mon = await api.getMonitoringSummary();
                  if (mon.total_requests > 0) {
                    const next = {
                      ...form,
                      total_invocations: Math.max(1000, mon.total_requests * 1000),
                      avg_duration_ms: Math.max(10, Math.round(mon.avg_response_ms)),
                    };
                    setForm(next);
                    await runAnalysis(next);
                  }
                } catch {
                  // ignore
                }
              }}
              className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              Use SmartCart Metrics
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Uses configurable local assumptions (not live AWS billing).
          </p>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Monthly / Workload Invocations</label>
            <input
              type="number"
              min={1}
              value={form.total_invocations}
              onChange={(e) => setForm({ ...form, total_invocations: Number(e.target.value) })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Avg Duration (ms)</label>
              <input
                type="number"
                min={1}
                value={form.avg_duration_ms}
                onChange={(e) => setForm({ ...form, avg_duration_ms: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Memory (MB)</label>
              <select
                value={form.memory_mb}
                onChange={(e) => setForm({ ...form, memory_mb: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white"
              >
                {[128, 256, 512, 1024, 1536, 2048, 3008].map((m) => (
                  <option key={m} value={m}>
                    {m} MB
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">$ / GB-Second</label>
              <input
                type="number"
                step="0.000001"
                value={form.cost_per_gb_second}
                onChange={(e) => setForm({ ...form, cost_per_gb_second: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">$ / 1M Invocations</label>
              <input
                type="number"
                step="0.01"
                value={form.cost_per_million_invocations}
                onChange={(e) =>
                  setForm({ ...form, cost_per_million_invocations: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 hover:brightness-110"
          >
            Calculate Cost &amp; Memory Sweep
          </button>

          {analysis && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold text-cyan-300">Engine Cost Insights</div>
              {analysis.recommendations.map((rec, i) => (
                <div key={i} className="rounded-lg bg-[#081228] p-2.5 text-xs text-slate-300 leading-relaxed">
                  {rec}
                </div>
              ))}
            </div>
          )}
        </form>

        {/* Cost Metrics & Sweep Chart */}
        <div className="xl:col-span-8 space-y-5">
          {analysis && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetricCard
                  title="Estimated Total Cost"
                  value={`$${analysis.estimated_execution_cost_usd.toFixed(4)}`}
                  subtitle={`${analysis.gb_seconds.toFixed(1)} GB-seconds`}
                  icon={DollarSign}
                  accent="cyan"
                />
                <MetricCard
                  title="Memory-Based Cost"
                  value={`$${analysis.memory_based_cost_usd.toFixed(4)}`}
                  subtitle="Compute GB-s spend"
                  icon={DollarSign}
                  accent="blue"
                />
                <MetricCard
                  title="Invocation-Based Cost"
                  value={`$${analysis.invocation_based_cost_usd.toFixed(4)}`}
                  subtitle={`$${analysis.cost_per_1k_requests.toFixed(5)} / 1K reqs`}
                  icon={DollarSign}
                  accent="violet"
                />
                <MetricCard
                  title="Optimal Memory Tier"
                  value={`${analysis.optimal_memory_mb} MB`}
                  subtitle={`Up to ${analysis.potential_savings_pct.toFixed(1)}% potential savings`}
                  icon={TrendingDown}
                  accent="emerald"
                />
              </div>

              <ChartCard
                title="Memory Tier Sweep: Total Cost vs Projected Duration"
                subtitle="Evaluates CPU speedup vs memory price across 128 MB to 3008 MB"
                heightClass="h-72"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={analysis.memory_sweep}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="memory_mb" stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `${v}MB`} />
                    <YAxis yAxisId="left" stroke="#22d3ee" fontSize={11} tickFormatter={(v) => `$${Number(v).toFixed(3)}`} />
                    <YAxis yAxisId="right" orientation="right" stroke="#f59e0b" fontSize={11} tickFormatter={(v) => `${v}ms`} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0a1328",
                        borderColor: "rgba(56, 189, 248, 0.3)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar yAxisId="left" dataKey="total_cost_usd" name="Total Cost ($)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="estimated_duration_ms" name="Est. Duration (ms)" stroke="#f59e0b" strokeWidth={2.5} />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartCard>
            </>
          )}

          {/* Experiment Cost Delta Table */}
          {expCostCompare && experiments.length > 0 && (
            <div className="enterprise-card rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Cost Comparison Across Saved Experiments
                  </h3>
                  <p className="text-xs text-slate-400">
                    Cheapest: <span className="text-emerald-300 font-semibold">{expCostCompare.cheapest_name}</span> • Max spread:{" "}
                    <span className="text-cyan-300 font-mono">{expCostCompare.max_savings_pct}%</span>
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-700/60 text-slate-400">
                      <th className="py-2 px-3">Experiment</th>
                      <th className="py-2 px-3">Memory</th>
                      <th className="py-2 px-3">Avg Duration</th>
                      <th className="py-2 px-3">Run Cost</th>
                      <th className="py-2 px-3">Cost / 1K Reqs</th>
                      <th className="py-2 px-3">Delta vs Cheapest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {expCostCompare.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 px-3 font-medium text-white">{item.name}</td>
                        <td className="py-2 px-3 font-mono text-slate-300">{item.memory_mb} MB</td>
                        <td className="py-2 px-3 font-mono text-slate-300">{item.avg_duration_ms} ms</td>
                        <td className="py-2 px-3 font-mono text-cyan-300">${item.estimated_cost_usd.toFixed(5)}</td>
                        <td className="py-2 px-3 font-mono text-white">${item.cost_per_1k_requests.toFixed(5)}</td>
                        <td className="py-2 px-3 font-mono">
                          {item.delta_vs_cheapest_pct === 0 ? (
                            <span className="text-emerald-300 font-semibold">Best (0%)</span>
                          ) : (
                            <span className="text-amber-300">+{item.delta_vs_cheapest_pct}%</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
