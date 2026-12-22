import React from "react";

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: "cyan" | "blue" | "emerald" | "amber" | "rose" | "violet";
}

const ACCENT_MAP = {
  cyan: "text-cyan-400 bg-cyan-500/10 border-cyan-500/25",
  blue: "text-blue-400 bg-blue-500/10 border-blue-500/25",
  emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
  amber: "text-amber-400 bg-amber-500/10 border-amber-500/25",
  rose: "text-rose-400 bg-rose-500/10 border-rose-500/25",
  violet: "text-violet-400 bg-violet-500/10 border-violet-500/25",
};

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = "cyan",
}) => {
  return (
    <div className="enterprise-card rounded-xl p-4 transition-all duration-200 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-400 truncate">{title}</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tracking-tight text-white">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-[11px] text-slate-400 truncate">{subtitle}</p>
          )}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${ACCENT_MAP[accent]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
};
