import React from "react";
import { LogOut, Menu, RefreshCw, ShieldCheck, ShoppingBag } from "lucide-react";
import type { PageId, StoreUser } from "../../types";

interface HeaderProps {
  activePage: PageId;
  onRefresh: () => void;
  refreshing: boolean;
  onOpenMobileMenu: () => void;
  adminUser: StoreUser | null;
  onLogout: () => void;
  onOpenStore: () => void;
}

const PAGE_TITLES: Record<PageId, { title: string; subtitle: string }> = {
  overview: {
    title: "Real-Traffic Telemetry Overview",
    subtitle: "Live KPIs, latency percentiles, error rate, and projected serverless cost from SmartCart requests",
  },
  "live-monitoring": {
    title: "Live Request Monitoring",
    subtitle: "Real-time SmartCart HTTP request stream captured by FastAPI monitoring middleware",
  },
  "api-analytics": {
    title: "API Performance Analytics",
    subtitle: "Request volume, P50/P90/P95/P99 latency, status codes, slow routes, and traffic peaks",
  },
  "user-activity": {
    title: "User Activity Analytics",
    subtitle: "Privacy-safe correlation between SmartCart shopper actions and backend API endpoints",
  },
  "request-history": {
    title: "Request History",
    subtitle: "Searchable, filterable, paginated telemetry log stored in local SQLite",
  },
  "bottleneck-detection": {
    title: "Bottleneck Detection",
    subtitle: "Rule-based diagnostics separating measured request telemetry from potential causes",
  },
  performance: {
    title: "Performance Monitoring",
    subtitle: "Analyze Real User Traffic from SmartCart alongside historical baseline runs",
  },
  concurrency: {
    title: "Concurrency Analyzer",
    subtitle: "Model Low, Medium, and High concurrency caps against SmartCart traffic rates",
  },
  queue: {
    title: "Queue & Batching Analysis",
    subtitle: "Local SQS-like queue simulator comparing Direct, Buffered, and Buffered Batch processing",
  },
  experiments: {
    title: "Experiment Comparison",
    subtitle: "Compare saved serverless configurations in SQLite and find best performers per metric",
  },
  cost: {
    title: "Cost Optimization Engine",
    subtitle: "Configurable GB-second and invocation cost breakdown with memory-tier sizing sweep",
  },
  alerts: {
    title: "Alerts & Activity Logs",
    subtitle: "Threshold violations for latency, throttling, error spikes, memory, and queue depth",
  },
  settings: {
    title: "Platform Settings",
    subtitle: "Tune SLA alert thresholds, local pricing assumptions, and telemetry data management",
  },
};

export const Header: React.FC<HeaderProps> = ({
  activePage,
  onRefresh,
  refreshing,
  onOpenMobileMenu,
  adminUser,
  onLogout,
  onOpenStore,
}) => {
  const meta = PAGE_TITLES[activePage];

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] bg-[#060916]/85 px-4 py-3.5 backdrop-blur-xl sm:px-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:text-white"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
            {meta.title}
          </h1>
          <p className="text-xs text-slate-400">{meta.subtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          onClick={onOpenStore}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">SmartCart Store</span>
        </button>

        {adminUser?.role === "admin" && (
          <div className="hidden md:flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 text-[11px] font-medium text-cyan-200">
            <ShieldCheck className="h-3.5 w-3.5 text-cyan-300" />
            <span>{adminUser.full_name}</span>
            <button
              onClick={onLogout}
              className="ml-1 text-slate-400 hover:text-rose-300"
              title="Sign Out Admin"
            >
              <LogOut className="h-3 w-3" />
            </button>
          </div>
        )}

        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>
    </header>
  );
};
