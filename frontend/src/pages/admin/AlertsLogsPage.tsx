import React, { useEffect, useState } from "react";
import { Bell, Check, Trash2 } from "lucide-react";
import { api } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { AlertLog } from "../../types";

interface AlertsLogsPageProps {
  onAlertsChanged: () => void;
}

export const AlertsLogsPage: React.FC<AlertsLogsPageProps> = ({ onAlertsChanged }) => {
  const [alerts, setAlerts] = useState<AlertLog[]>([]);
  const [severity, setSeverity] = useState("all");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const list = await api.getAlerts(severity, category);
      setAlerts(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [severity, category]);

  const handleAck = async (id: number) => {
    const updated = await api.acknowledgeAlert(id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? updated : a)));
    onAlertsChanged();
  };

  const handleClearAck = async () => {
    await api.clearAcknowledgedAlerts();
    await loadAlerts();
    onAlertsChanged();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-cyan-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">
              Simulated Alerts &amp; Activity History ({alerts.length})
            </h2>
            <p className="text-xs text-slate-400">
              Triggered automatically when simulation or queue runs breach configured SLA thresholds.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Categories</option>
            <option value="latency">High Latency</option>
            <option value="error_rate">Error Rate</option>
            <option value="throttling">Throttling</option>
            <option value="queue_backlog">Queue Backlog</option>
            <option value="memory">Memory Utilization</option>
            <option value="system">System</option>
          </select>

          <button
            onClick={handleClearAck}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Acknowledged</span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="text-xs text-slate-400">Loading activity logs...</div>
        ) : alerts.length === 0 ? (
          <div className="enterprise-card rounded-xl p-8 text-center text-xs text-slate-400">
            No alerts match the selected filters.
          </div>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className={`enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 ${
                alert.acknowledged ? "opacity-65" : ""
              }`}
            >
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={alert.severity} />
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-300">
                    {alert.category.replace("_", " ")}
                  </span>
                  <span className="text-sm font-semibold text-white">{alert.title}</span>
                </div>
                <p className="text-xs text-slate-300">{alert.message}</p>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 font-mono">
                  <span>{new Date(alert.created_at).toLocaleString()}</span>
                  <span>Source: {alert.source}</span>
                  {alert.metric_name && (
                    <span>
                      {alert.metric_name}: {alert.metric_value} (threshold {alert.threshold_value})
                    </span>
                  )}
                </div>
              </div>

              <div>
                {alert.acknowledged ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    <span>Acknowledged</span>
                  </span>
                ) : (
                  <button
                    onClick={() => handleAck(alert.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Acknowledge</span>
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
