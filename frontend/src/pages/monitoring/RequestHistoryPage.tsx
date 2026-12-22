import React, { useEffect, useState } from "react";
import { Database, Search } from "lucide-react";
import { api } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { RequestTelemetryRecord } from "../../types";

export const RequestHistoryPage: React.FC = () => {
  const [items, setItems] = useState<RequestTelemetryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [httpMethod, setHttpMethod] = useState("all");
  const [successFilter, setSuccessFilter] = useState("all");
  const [includeAdmin, setIncludeAdmin] = useState(true);
  const [minMs, setMinMs] = useState("");
  const [maxMs, setMaxMs] = useState("");
  const [page, setPage] = useState(0);
  const pageSize = 25;
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMonitoringRequests({
        search: search || undefined,
        category,
        httpMethod,
        success: successFilter === "all" ? undefined : successFilter,
        minDurationMs: minMs ? Number(minMs) : undefined,
        maxDurationMs: maxMs ? Number(maxMs) : undefined,
        includeAdmin,
        limit: pageSize,
        offset: page * pageSize,
      });
      setItems(res.items);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [search, category, httpMethod, successFilter, includeAdmin, minMs, maxMs, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="enterprise-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Persisted Request Telemetry History ({total} rows)
              </h2>
              <p className="text-xs text-slate-400">
                Stored in SQLite (`request_telemetry`) with correlation IDs and anonymized user hashes.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAdmin}
              onChange={(e) => {
                setPage(0);
                setIncludeAdmin(e.target.checked);
              }}
              className="rounded border-slate-600 bg-slate-900 text-cyan-500"
            />
            <span>Include Admin Operations</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(0);
                setSearch(e.target.value);
              }}
              placeholder="Search request ID, correlation ID, endpoint..."
              className="w-full rounded-lg border border-sky-400/20 bg-[#081228] pl-8 pr-3 py-1.5 text-white"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setPage(0);
              setCategory(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-slate-200"
          >
            <option value="all">All Categories</option>
            <option value="Authentication">Authentication</option>
            <option value="Product Browsing">Product Browsing</option>
            <option value="Product Search">Product Search</option>
            <option value="Product Details">Product Details</option>
            <option value="Cart Operations">Cart Operations</option>
            <option value="Wishlist Operations">Wishlist Operations</option>
            <option value="Checkout">Checkout</option>
            <option value="Order Management">Order Management</option>
            <option value="Admin Operations">Admin Operations</option>
            <option value="Other API Requests">Other API Requests</option>
          </select>

          <select
            value={httpMethod}
            onChange={(e) => {
              setPage(0);
              setHttpMethod(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-slate-200"
          >
            <option value="all">All Methods</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
          </select>

          <select
            value={successFilter}
            onChange={(e) => {
              setPage(0);
              setSuccessFilter(e.target.value);
            }}
            className="rounded-lg border border-sky-400/20 bg-[#081228] px-2.5 py-1.5 text-slate-200"
          >
            <option value="all">Success &amp; Failed</option>
            <option value="true">Success Only</option>
            <option value="false">Failed Only</option>
          </select>

          <div className="flex gap-1.5">
            <input
              type="number"
              placeholder="Min ms"
              value={minMs}
              onChange={(e) => {
                setPage(0);
                setMinMs(e.target.value);
              }}
              className="w-1/2 rounded-lg border border-sky-400/20 bg-[#081228] px-2 py-1.5 font-mono text-white"
            />
            <input
              type="number"
              placeholder="Max ms"
              value={maxMs}
              onChange={(e) => {
                setPage(0);
                setMaxMs(e.target.value);
              }}
              className="w-1/2 rounded-lg border border-sky-400/20 bg-[#081228] px-2 py-1.5 font-mono text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/60 text-slate-400">
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Request ID</th>
                <th className="py-2.5 px-3">Correlation ID</th>
                <th className="py-2.5 px-3">User Hash</th>
                <th className="py-2.5 px-3">Method &amp; Endpoint</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Duration</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    Loading request history...
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/35">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                      {new Date(r.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">
                      {r.request_id.slice(0, 10)}...
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                      {r.correlation_id.slice(0, 10)}...
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-violet-300">
                      {r.user_id_hash || "anon"}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cyan-300">
                      <span className="text-white font-semibold mr-1.5">{r.http_method}</span>
                      {r.endpoint}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{r.category}</td>
                    <td className="py-2.5 px-3 font-mono text-amber-300">
                      {r.duration_ms.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={r.success ? `${r.status_code} ok` : `${r.status_code} err`} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs text-slate-400">
          <span>
            Page {page + 1} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page + 1 >= totalPages}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
