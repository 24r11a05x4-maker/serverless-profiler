import React, { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Lightbulb, ShieldAlert } from "lucide-react";
import { api } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { RecommendationsPayload, WorkloadDataSource } from "../../types";

interface RecommendationsPageProps {
  selectedSimId: number | null;
}

export const RecommendationsPage: React.FC<RecommendationsPageProps> = ({ selectedSimId }) => {
  const [source, setSource] = useState<WorkloadDataSource>("simulated_workload");
  const [data, setData] = useState<RecommendationsPayload | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getRecommendations(selectedSimId, source)
      .then(setData)
      .finally(() => setLoading(false));
  }, [selectedSimId, source]);

  const items =
    data?.recommendations.filter(
      (r) => severityFilter === "all" || r.severity === severityFilter
    ) || [];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
            <Lightbulb className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Rule-Based Recommendations for: {data?.simulation_name || "Active Workload"}
            </h2>
            <p className="text-xs text-slate-400">
              Deterministic rules evaluated against simulated latency, throttling, queue depth, memory, errors, and cost.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-sky-400/20 bg-[#081228] p-0.5 text-xs mr-2">
            <button
              onClick={() => setSource("simulated_workload")}
              className={`rounded-md px-2.5 py-1 font-medium ${
                source === "simulated_workload"
                  ? "bg-cyan-500/25 text-cyan-200"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Simulated
            </button>
            <button
              onClick={() => setSource("real_user_traffic")}
              className={`rounded-md px-2.5 py-1 font-medium ${
                source === "real_user_traffic"
                  ? "bg-emerald-500/25 text-emerald-200"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Real User Traffic
            </button>
          </div>
          {["all", "critical", "warning", "info"].map((sev) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                severityFilter === sev
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/35"
                  : "bg-slate-900/70 text-slate-400 border border-slate-700/50 hover:text-white"
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-xs text-slate-400">Evaluating recommendation rules...</div>
      ) : items.length === 0 ? (
        <div className="enterprise-card rounded-xl p-8 text-center space-y-2">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
          <div className="text-sm font-semibold text-white">No Optimization Issues Detected</div>
          <p className="text-xs text-slate-400">
            All observed metrics for this simulation fall within configured thresholds.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {items.map((rec) => (
            <div key={rec.id} className="enterprise-card rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {rec.severity === "critical" ? (
                    <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />
                  )}
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                      {rec.category}
                    </span>
                    <h3 className="text-sm font-semibold text-white">{rec.issue_identified}</h3>
                  </div>
                </div>
                <StatusBadge status={rec.severity} />
              </div>

              {/* Supporting Metrics */}
              <div className="rounded-lg bg-[#081228] border border-slate-700/50 p-3">
                <div className="text-[11px] font-medium text-slate-400 mb-2">
                  Supporting Metrics
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(rec.supporting_metrics).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2 bg-slate-900/60 rounded px-2.5 py-1">
                      <span className="text-slate-400 truncate">{k.replace(/_/g, " ")}</span>
                      <span className="font-mono font-semibold text-cyan-300">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <ArrowRight className="h-3.5 w-3.5 text-cyan-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-slate-200">Suggested Action: </span>
                    <span className="text-slate-300">{rec.suggested_action}</span>
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2.5 text-emerald-200">
                  <span className="font-semibold">Expected Benefit: </span>
                  {rec.expected_benefit}
                </div>
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-amber-200">
                  <span className="font-semibold">Possible Trade-off: </span>
                  {rec.possible_tradeoff}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
