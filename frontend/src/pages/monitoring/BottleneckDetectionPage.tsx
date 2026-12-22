import React, { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Play, Radar, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { BottleneckDetectionResponse, RealWorkloadProfile } from "../../types";

interface BottleneckDetectionPageProps {
  onSendToConcurrency?: (profile?: RealWorkloadProfile) => void;
}

export const BottleneckDetectionPage: React.FC<BottleneckDetectionPageProps> = ({
  onSendToConcurrency,
}) => {
  const [data, setData] = useState<BottleneckDetectionResponse | null>(null);
  const [profile, setProfile] = useState<RealWorkloadProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [recs, wp] = await Promise.all([
        api.getMonitoringRecommendations(),
        api.getMonitoringWorkloadProfile(),
      ]);
      setData(recs);
      setProfile(wp);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Rule-Based Bottleneck Detection — REAL USER TRAFFIC ({data?.total_analyzed_requests ?? 0} requests analyzed)
            </h2>
            <p className="text-xs text-slate-400">
              Separates verified telemetry measurements from potential root causes requiring deeper investigation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Re-Scan</span>
          </button>

          {profile && profile.total_recorded_requests > 0 && onSendToConcurrency && (
            <button
              onClick={() => onSendToConcurrency(profile)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Analyze in Concurrency Analyzer</span>
            </button>
          )}
        </div>
      </div>

      {/* Severity Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="enterprise-card rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Analyzed Requests</div>
            <div className="mt-1 font-mono text-xl font-bold text-white">
              {data.total_analyzed_requests}
            </div>
          </div>
          <div className="enterprise-card rounded-xl p-3.5 border border-rose-500/25">
            <div className="text-[11px] text-rose-300">Critical Findings</div>
            <div className="mt-1 font-mono text-xl font-bold text-rose-300">
              {data.recommendations.filter((r) => r.severity.toLowerCase() === "critical").length}
            </div>
          </div>
          <div className="enterprise-card rounded-xl p-3.5 border border-amber-500/25">
            <div className="text-[11px] text-amber-300">High / Warning</div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-300">
              {data.recommendations.filter((r) => ["high", "warning", "medium"].includes(r.severity.toLowerCase())).length}
            </div>
          </div>
          <div className="enterprise-card rounded-xl p-3.5 border border-emerald-500/25">
            <div className="text-[11px] text-emerald-300">Status</div>
            <div className="mt-1 text-sm font-bold text-emerald-300">
              {data.recommendations.length === 0 ? "All Healthy" : `${data.recommendations.length} Flagged`}
            </div>
          </div>
        </div>
      )}

      {/* Category Counts Derived from Real Traffic */}
      {profile && profile.category_counts.length > 0 && (
        <div className="enterprise-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-white">
              Observed Real-User Request Pattern Breakdown
            </h3>
            <span className="text-[11px] text-slate-400">{profile.note}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {profile.category_counts.map((c) => (
              <div key={c.category} className="rounded-lg border border-slate-800 bg-[#081228] p-3">
                <div className="text-[11px] text-slate-400 truncate">{c.category}</div>
                <div className="mt-1 font-mono text-lg font-semibold text-white">
                  {c.request_count} <span className="text-xs text-cyan-300">({c.share_pct}%)</span>
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Avg {c.avg_duration_ms}ms • P95 {c.p95_latency_ms}ms
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-slate-400">Running rule-based bottleneck detector...</div>
      ) : (data?.recommendations.length ?? 0) === 0 ? (
        <div className="enterprise-card rounded-xl p-8 text-center space-y-2">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
          <div className="text-sm font-semibold text-white">No Bottlenecks Flagged Yet</div>
          <p className="text-xs text-slate-400">
            All recorded SmartCart API endpoints are currently operating within healthy response time and failure thresholds.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data?.recommendations.map((rec) => (
            <div key={rec.id} className="enterprise-card rounded-xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  {rec.severity === "critical" ? (
                    <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                      {rec.rule} • {rec.affected_endpoint}
                    </div>
                    <h3 className="text-sm font-semibold text-white">{rec.identified_problem}</h3>
                  </div>
                </div>
                <StatusBadge status={rec.severity} />
              </div>

              <div className="rounded-lg bg-[#081228] border border-slate-700/50 p-3">
                <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                  Supporting Request Metrics
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(rec.supporting_request_metrics).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between bg-slate-900/60 rounded px-2.5 py-1"
                    >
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
                    <span className="font-semibold text-slate-200">Suggested Optimization: </span>
                    <span className="text-slate-300">{rec.suggested_optimization}</span>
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
                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-2.5 text-sky-200">
                  <span className="font-semibold">Measured vs Potential Causes: </span>
                  {rec.measured_vs_potential_causes}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
