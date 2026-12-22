import React from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Cpu,
  Database,
  DollarSign,
  FlaskConical,
  Gauge,
  Layers,
  LayoutDashboard,
  Radar,
  Radio,
  Settings,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import type { PageId } from "../../types";

interface SidebarProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  unackAlertsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSwitchToStore: () => void;
}

const MONITORING_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Profiler Overview", icon: LayoutDashboard },
  { id: "live-monitoring", label: "Live Request Monitoring", icon: Radio },
  { id: "api-analytics", label: "API Performance Analytics", icon: BarChart3 },
  { id: "user-activity", label: "User Activity Analytics", icon: Users },
  { id: "request-history", label: "Request History", icon: Database },
  { id: "bottleneck-detection", label: "Bottleneck Detection", icon: Radar },
];

const PROFILER_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "performance", label: "Performance Monitoring", icon: Activity },
  { id: "concurrency", label: "Concurrency Analyzer", icon: Gauge },
  { id: "queue", label: "Queue & Batching", icon: Layers },
  { id: "experiments", label: "Experiment Comparison", icon: FlaskConical },
  { id: "cost", label: "Cost Optimization", icon: DollarSign },
  { id: "alerts", label: "Alerts & Logs", icon: Bell },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  unackAlertsCount,
  mobileOpen,
  onCloseMobile,
  onSwitchToStore,
}) => {
  const renderNavButton = (item: {
    id: PageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }) => {
    const Icon = item.icon;
    const active = activePage === item.id;
    return (
      <button
        key={item.id}
        onClick={() => {
          onSelectPage(item.id);
          onCloseMobile();
        }}
        className={`group w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150 ${
          active
            ? "bg-gradient-to-r from-indigo-500/25 via-cyan-500/15 to-transparent text-white border border-cyan-400/35 shadow-sm"
            : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100 border border-transparent"
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              active ? "text-cyan-300" : "text-slate-500 group-hover:text-cyan-300"
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {item.id === "alerts" && unackAlertsCount > 0 && (
          <span className="inline-flex items-center justify-center rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300 border border-rose-500/30">
            {unackAlertsCount}
          </span>
        )}
      </button>
    );
  };

  const navContent = (
    <div className="flex h-full flex-col bg-[#060916]/95 border-r border-white/[0.07] backdrop-blur-xl">
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 shadow-lg shadow-cyan-500/20">
            <Cpu className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">
              Serverless<span className="text-cyan-300">Pulse</span>
            </div>
            <div className="text-[11px] font-medium text-slate-400">
              SmartCart Telemetry Engine
            </div>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-3.5 pt-3.5">
        <button
          onClick={onSwitchToStore}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          <span>Shop SmartCart Storefront</span>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div className="space-y-1">
          <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-cyan-400/80">
            SmartCart Telemetry
          </div>
          {MONITORING_ITEMS.map(renderNavButton)}
        </div>

        <div className="space-y-1">
          <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Optimization &amp; Cost Suite
          </div>
          {PROFILER_ITEMS.map(renderNavButton)}
        </div>
      </nav>

      <div className="p-3.5 border-t border-white/[0.07]">
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              Live Capture Mode
            </span>
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Driven directly by real SmartCart shopper requests. Manual workload generator retired.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onCloseMobile} />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
};
