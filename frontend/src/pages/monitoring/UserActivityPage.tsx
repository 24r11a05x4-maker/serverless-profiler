import React, { useEffect, useState } from "react";
import { ShieldCheck, Users } from "lucide-react";
import { api } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { UserActivityTimelineResponse } from "../../types";

export const UserActivityPage: React.FC = () => {
  const [data, setData] = useState<UserActivityTimelineResponse | null>(null);
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMonitoringUserActivity({ limit: 80, category });
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [category]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Privacy Notice Banner */}
      <div className="enterprise-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              User Activity &amp; Request Correlation Timeline
            </h2>
            <p className="text-xs text-slate-400">
              Maps SmartCart customer journeys (browse, search, cart, wishlist, checkout) to exact backend API endpoints.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>SHA-256 Anonymized IDs</span>
          </span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Categories</option>
            <option value="Product Browsing">Product Browsing</option>
            <option value="Product Search">Product Search</option>
            <option value="Product Details">Product Details</option>
            <option value="Cart Operations">Cart Operations</option>
            <option value="Wishlist Operations">Wishlist Operations</option>
            <option value="Checkout">Checkout</option>
            <option value="Order Management">Order Management</option>
            <option value="Authentication">Authentication</option>
          </select>
        </div>
      </div>

      {/* Most Frequent Operations */}
      <div className="enterprise-card rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">
          Top Backend-Generating User Activities
        </h3>
        {loading && !data ? (
          <div className="text-xs text-slate-400">Loading activity summary...</div>
        ) : (data?.top_activities.length ?? 0) === 0 ? (
          <div className="text-xs text-slate-400">
            No user activities recorded yet. Browse or shop in SmartCart Storefront first.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data?.top_activities.slice(0, 8).map((act, idx) => (
              <div key={idx} className="rounded-lg border border-slate-800 bg-[#081228] p-3">
                <div className="text-[11px] text-cyan-300 font-medium">{act.category}</div>
                <div className="mt-0.5 text-xs font-semibold text-white truncate">{act.activity}</div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-slate-300">
                  <span>{act.count} reqs</span>
                  <span>{act.avg_duration_ms} ms avg</span>
                  {act.failures > 0 && <span className="text-rose-300">{act.failures} err</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Correlated Timeline */}
      <div className="enterprise-card rounded-xl p-5 overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white">Correlated Activity Timeline</h3>
          <span className="text-[11px] text-slate-400">{data?.privacy_notice}</span>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/60 text-slate-400">
              <th className="py-2.5 px-3">Timestamp</th>
              <th className="py-2.5 px-3">User Hash</th>
              <th className="py-2.5 px-3">User Activity</th>
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3">API Endpoint</th>
              <th className="py-2.5 px-3">Duration</th>
              <th className="py-2.5 px-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {(data?.timeline || []).map((row) => (
              <tr key={row.id} className="hover:bg-slate-800/35">
                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                  {new Date(row.timestamp).toLocaleString()}
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-violet-300">
                  {row.user_id_hash}
                </td>
                <td className="py-2.5 px-3 font-medium text-white">{row.activity}</td>
                <td className="py-2.5 px-3 text-slate-300">{row.category}</td>
                <td className="py-2.5 px-3 font-mono text-cyan-300">
                  {row.http_method} {row.endpoint}
                </td>
                <td className="py-2.5 px-3 font-mono text-amber-300">
                  {row.duration_ms.toFixed(2)} ms
                </td>
                <td className="py-2.5 px-3">
                  <StatusBadge status={row.success ? `${row.status_code} ok` : `${row.status_code} failed`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
