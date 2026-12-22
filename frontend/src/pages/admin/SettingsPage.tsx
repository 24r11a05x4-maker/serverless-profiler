import React, { useEffect, useState } from "react";
import { RotateCcw, Save, Settings as SettingsIcon } from "lucide-react";
import { api } from "../../services/api";
import type { AppSettings } from "../../types";

interface SettingsPageProps {
  settings: AppSettings | null;
  onSettingsUpdated: (next: AppSettings) => void;
  onDataReset: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSettingsUpdated,
  onDataReset,
}) => {
  const [form, setForm] = useState<AppSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  if (!form) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateSettings({
        default_total_requests: form.default_total_requests,
        default_rps: form.default_rps,
        default_duration_sec: form.default_duration_sec,
        default_memory_mb: form.default_memory_mb,
        default_concurrency_limit: form.default_concurrency_limit,
        default_batch_size: form.default_batch_size,
        default_processing_ms: form.default_processing_ms,
        latency_p95_threshold_ms: form.latency_p95_threshold_ms,
        error_rate_threshold_pct: form.error_rate_threshold_pct,
        throttle_rate_threshold_pct: form.throttle_rate_threshold_pct,
        queue_backlog_threshold: form.queue_backlog_threshold,
        memory_utilization_threshold_pct: form.memory_utilization_threshold_pct,
        cost_per_gb_second: form.cost_per_gb_second,
        cost_per_million_invocations: form.cost_per_million_invocations,
        theme_preference: form.theme_preference,
      });
      onSettingsUpdated(updated);
      setMessage("Settings saved to SQLite successfully.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async (reseed: boolean) => {
    setResetting(true);
    setMessage(null);
    try {
      await api.resetData(reseed);
      onDataReset();
      setMessage(
        reseed
          ? "Database cleared and re-seeded with baseline telemetry."
          : "All local telemetry, experiments, and alerts cleared."
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 animate-fade-in">
      {message && (
        <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Simulation Defaults */}
        <div className="enterprise-card rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <SettingsIcon className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Default Simulation Settings</h3>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Default Requests</label>
              <input
                type="number"
                value={form.default_total_requests}
                onChange={(e) =>
                  setForm({ ...form, default_total_requests: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Default RPS</label>
              <input
                type="number"
                value={form.default_rps}
                onChange={(e) => setForm({ ...form, default_rps: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Default Memory (MB)</label>
              <input
                type="number"
                value={form.default_memory_mb}
                onChange={(e) => setForm({ ...form, default_memory_mb: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Default Concurrency Limit</label>
              <input
                type="number"
                value={form.default_concurrency_limit}
                onChange={(e) =>
                  setForm({ ...form, default_concurrency_limit: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Default Batch Size</label>
              <input
                type="number"
                value={form.default_batch_size}
                onChange={(e) => setForm({ ...form, default_batch_size: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Default Processing (ms)</label>
              <input
                type="number"
                value={form.default_processing_ms}
                onChange={(e) =>
                  setForm({ ...form, default_processing_ms: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
          </div>
        </div>

        {/* Performance Thresholds */}
        <div className="enterprise-card rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Performance &amp; Alert Thresholds</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">P95 Latency Threshold (ms)</label>
              <input
                type="number"
                value={form.latency_p95_threshold_ms}
                onChange={(e) =>
                  setForm({ ...form, latency_p95_threshold_ms: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Error Rate Threshold (%)</label>
              <input
                type="number"
                step="0.1"
                value={form.error_rate_threshold_pct}
                onChange={(e) =>
                  setForm({ ...form, error_rate_threshold_pct: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Throttle Rate Threshold (%)</label>
              <input
                type="number"
                step="0.1"
                value={form.throttle_rate_threshold_pct}
                onChange={(e) =>
                  setForm({ ...form, throttle_rate_threshold_pct: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Queue Backlog Threshold</label>
              <input
                type="number"
                value={form.queue_backlog_threshold}
                onChange={(e) =>
                  setForm({ ...form, queue_backlog_threshold: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-slate-300 mb-1">Memory Utilization Alert (%)</label>
              <input
                type="number"
                step="1"
                value={form.memory_utilization_threshold_pct}
                onChange={(e) =>
                  setForm({ ...form, memory_utilization_threshold_pct: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
          </div>
        </div>

        {/* Cost Assumptions & Theme */}
        <div className="enterprise-card rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Cost Assumptions &amp; Theme</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Price per GB-Second ($)</label>
              <input
                type="number"
                step="0.000001"
                value={form.cost_per_gb_second}
                onChange={(e) => setForm({ ...form, cost_per_gb_second: Number(e.target.value) })}
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Price per 1M Invocations ($)</label>
              <input
                type="number"
                step="0.01"
                value={form.cost_per_million_invocations}
                onChange={(e) =>
                  setForm({ ...form, cost_per_million_invocations: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 font-mono text-white"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-slate-300 mb-1">Theme Preference</label>
              <select
                value={form.theme_preference}
                onChange={(e) =>
                  setForm({
                    ...form,
                    theme_preference: e.target.value as "dark-navy" | "midnight-slate",
                  })
                }
                className="w-full rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-2 text-white"
              >
                <option value="dark-navy">Dark Navy Enterprise (Cyan / Blue)</option>
                <option value="midnight-slate">Midnight Slate (Neutral Dark)</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Configuration"}</span>
          </button>
        </div>

        {/* Data Reset */}
        <div className="enterprise-card rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Local SQLite Data Management</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Reset all local simulations, invocation logs, concurrency runs, queue runs, saved experiments, and alert history.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={resetting}
              onClick={() => handleReset(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset &amp; Re-seed Baseline</span>
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => handleReset(false)}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Clear All Data</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};
