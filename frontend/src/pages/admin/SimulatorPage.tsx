import React, { useEffect, useRef, useState } from "react";
import { BookmarkPlus, Play, RotateCcw, Square } from "lucide-react";
import {
  Area,
  AreaChart,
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
import type { AppSettings, SimulationConfig, SimulationRun, TrafficPattern } from "../../types";

interface SimulatorPageProps {
  settings: AppSettings | null;
  onSimulationCompleted: (simId: number) => void;
  prefillConfig?: SimulationConfig | null;
  isAdmin?: boolean;
}

const MEMORY_OPTIONS = [128, 256, 512, 1024, 1536, 2048, 3008];

export const SimulatorPage: React.FC<SimulatorPageProps> = ({
  settings,
  onSimulationCompleted,
  prefillConfig,
  isAdmin,
}) => {
  const [config, setConfig] = useState<SimulationConfig>(
    prefillConfig || {
      name: "Interactive Burst Profile",
      total_requests: settings?.default_total_requests ?? 600,
      requests_per_second: settings?.default_rps ?? 60,
      test_duration_sec: settings?.default_duration_sec ?? 10,
      traffic_pattern: "bursty",
      memory_mb: settings?.default_memory_mb ?? 512,
      concurrency_limit: settings?.default_concurrency_limit ?? 25,
      batch_size: settings?.default_batch_size ?? 1,
      base_processing_ms: settings?.default_processing_ms ?? 140,
      run_async: true,
    }
  );

  useEffect(() => {
    if (prefillConfig) {
      setConfig({ ...prefillConfig, run_async: true });
      setBanner("Loaded statistical workload profile derived from Real SmartCart User Traffic.");
    }
  }, [prefillConfig]);

  const handleLoadRealTrafficProfile = async () => {
    setError(null);
    try {
      const wp = await api.getMonitoringWorkloadProfile();
      setConfig({ ...wp.suggested_simulator_config, run_async: true });
      setBanner(
        `Derived simulation profile from ${wp.total_recorded_requests} real SmartCart requests (historical pattern only, never replays customer calls).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Sign in as Admin in Real User Monitoring to import SmartCart traffic profiles."
      );
    }
  };

  const [activeRun, setActiveRun] = useState<SimulationRun | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savingExp, setSavingExp] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  const stopPolling = () => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);
    setSubmitting(true);
    stopPolling();

    try {
      const started = await api.startSimulation({ ...config, run_async: true });
      setActiveRun(started);

      if (started.status === "running") {
        pollRef.current = window.setInterval(async () => {
          try {
            const latest = await api.getSimulationStatus(started.id);
            setActiveRun(latest);
            if (latest.status !== "running") {
              stopPolling();
              onSimulationCompleted(latest.id);
              setBanner(
                `Simulation #${latest.id} ${latest.status} (${latest.total_invocations} invocations).`
              );
            }
          } catch (err) {
            stopPolling();
            setError(err instanceof Error ? err.message : "Failed polling simulation");
          }
        }, 350);
      } else {
        onSimulationCompleted(started.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start simulation");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStop = async () => {
    if (!activeRun || activeRun.status !== "running") return;
    try {
      const stopped = await api.stopSimulation(activeRun.id);
      setActiveRun(stopped);
      stopPolling();
      onSimulationCompleted(stopped.id);
      setBanner(`Simulation #${stopped.id} stopped at ${stopped.progress_pct}%.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop simulation");
    }
  };

  const handleReset = async () => {
    stopPolling();
    setError(null);
    try {
      await api.resetSimulations();
      setActiveRun(null);
      setBanner("Simulation history reset. Start a new run to generate fresh telemetry.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset simulations");
    }
  };

  const handleSaveExperiment = async () => {
    if (!activeRun) return;
    setSavingExp(true);
    try {
      const exp = await api.createExperiment({
        name: `${activeRun.name} (${activeRun.memory_mb}MB/C${activeRun.concurrency_limit})`,
        description: `Saved from simulation #${activeRun.id} (${activeRun.traffic_pattern})`,
        simulation_id: activeRun.id,
      });
      setBanner(`Saved Experiment #${exp.id}: "${exp.name}" to SQLite.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save experiment");
    } finally {
      setSavingExp(false);
    }
  };

  const isRunning = activeRun?.status === "running";

  return (
    <div className="space-y-6 animate-fade-in">
      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {banner && (
        <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Configuration Panel */}
        <form
          onSubmit={handleStart}
          className="enterprise-card rounded-xl p-5 xl:col-span-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">Workload Configuration</h2>
              <p className="text-xs text-slate-400">
                Parameters drive the local serverless concurrency, latency, and cost model.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={handleLoadRealTrafficProfile}
                className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                Import Real Traffic Profile
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Simulation Name
            </label>
            <input
              type="text"
              value={config.name}
              onChange={(e) => setConfig({ ...config, name: e.target.value })}
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Total Requests
              </label>
              <input
                type="number"
                min={10}
                max={20000}
                value={config.total_requests}
                onChange={(e) =>
                  setConfig({ ...config, total_requests: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Target RPS
              </label>
              <input
                type="number"
                min={1}
                max={5000}
                value={config.requests_per_second}
                onChange={(e) =>
                  setConfig({ ...config, requests_per_second: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Test Duration (sec)
              </label>
              <input
                type="number"
                min={2}
                max={120}
                value={config.test_duration_sec}
                onChange={(e) =>
                  setConfig({ ...config, test_duration_sec: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Traffic Pattern
              </label>
              <select
                value={config.traffic_pattern}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    traffic_pattern: e.target.value as TrafficPattern,
                  })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="constant">Constant</option>
                <option value="bursty">Bursty</option>
                <option value="gradual_increase">Gradual Increase</option>
                <option value="random">Random</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Memory Allocation (MB)
              </label>
              <select
                value={config.memory_mb}
                onChange={(e) =>
                  setConfig({ ...config, memory_mb: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
              >
                {MEMORY_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m} MB
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Concurrency Limit
              </label>
              <input
                type="number"
                min={1}
                max={2000}
                value={config.concurrency_limit}
                onChange={(e) =>
                  setConfig({ ...config, concurrency_limit: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Batch Size
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={config.batch_size}
                onChange={(e) =>
                  setConfig({ ...config, batch_size: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Processing Duration (ms)
              </label>
              <input
                type="number"
                min={10}
                max={10000}
                value={config.base_processing_ms}
                onChange={(e) =>
                  setConfig({ ...config, base_processing_ms: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={submitting || isRunning}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50 transition"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isRunning ? "Running..." : "Start Simulation"}</span>
            </button>

            <button
              type="button"
              onClick={handleStop}
              disabled={!isRunning}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 transition"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop Simulation</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Simulation</span>
            </button>
          </div>
        </form>

        {/* Live Progress & Telemetry Panel */}
        <div className="xl:col-span-7 space-y-5">
          <div className="enterprise-card rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  {activeRun ? activeRun.name : "Simulation Progress & Live Output"}
                </h2>
                <p className="text-xs text-slate-400">
                  {activeRun
                    ? `Run #${activeRun.id} • ${activeRun.processed_requests}/${activeRun.total_requests} requests processed`
                    : "Configure workload parameters on the left and click Start Simulation."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeRun && <StatusBadge status={activeRun.status} />}
                {activeRun && activeRun.status !== "running" && (
                  <button
                    onClick={handleSaveExperiment}
                    disabled={savingExp}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 transition"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>{savingExp ? "Saving..." : "Save as Experiment"}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Progress Bar */}
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                <span>Execution Progress</span>
                <span className="font-mono text-cyan-300">
                  {activeRun ? `${activeRun.progress_pct.toFixed(1)}%` : "0%"}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
                  style={{ width: `${activeRun?.progress_pct ?? 0}%` }}
                />
              </div>
            </div>

            {/* Live Stat Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">Invocations</div>
                <div className="mt-1 font-mono text-lg font-semibold text-white">
                  {activeRun?.total_invocations ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">P95 Latency</div>
                <div className="mt-1 font-mono text-lg font-semibold text-amber-300">
                  {activeRun ? `${activeRun.p95_latency_ms.toFixed(1)} ms` : "0 ms"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">Throttled</div>
                <div className="mt-1 font-mono text-lg font-semibold text-rose-300">
                  {activeRun?.throttled_requests ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">Peak Concurrency</div>
                <div className="mt-1 font-mono text-lg font-semibold text-cyan-300">
                  {activeRun?.peak_concurrent_executions ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">Throughput</div>
                <div className="mt-1 font-mono text-lg font-semibold text-emerald-300">
                  {activeRun ? `${activeRun.throughput_rps.toFixed(1)} RPS` : "0 RPS"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">Memory Util</div>
                <div className="mt-1 font-mono text-lg font-semibold text-violet-300">
                  {activeRun ? `${activeRun.avg_memory_utilization_pct.toFixed(1)}%` : "0%"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">Failed</div>
                <div className="mt-1 font-mono text-lg font-semibold text-rose-300">
                  {activeRun?.failed_executions ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400">Est. Cost</div>
                <div className="mt-1 font-mono text-lg font-semibold text-white">
                  {activeRun ? `$${activeRun.estimated_cost_usd.toFixed(5)}` : "$0.00000"}
                </div>
              </div>
            </div>
          </div>

          <ChartCard
            title="Live Execution & Concurrency Stream"
            subtitle="Invocations, concurrency, and throttling per simulated second"
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activeRun?.time_series || []}>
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
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Area
                  type="monotone"
                  dataKey="invocations"
                  name="Invocations"
                  stroke="#38bdf8"
                  fill="#38bdf8"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="concurrent_executions"
                  name="Concurrency"
                  stroke="#34d399"
                  fill="#34d399"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="throttled"
                  name="Throttled"
                  stroke="#fbbf24"
                  fill="#fbbf24"
                  fillOpacity={0.25}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
};
