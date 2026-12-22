import React from "react";

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const normalized = status.toLowerCase();
  let classes = "border-slate-600/40 bg-slate-800/70 text-slate-300";

  if (["completed", "success", "low", "info"].includes(normalized)) {
    classes = "border-emerald-500/30 bg-emerald-500/15 text-emerald-300";
  } else if (["running", "moderate"].includes(normalized)) {
    classes = "border-cyan-500/30 bg-cyan-500/15 text-cyan-300";
  } else if (["warning", "throttled", "high", "stopped"].includes(normalized)) {
    classes = "border-amber-500/30 bg-amber-500/15 text-amber-300";
  } else if (["failed", "critical"].includes(normalized)) {
    classes = "border-rose-500/30 bg-rose-500/15 text-rose-300";
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${classes}`}
    >
      {status}
    </span>
  );
};
