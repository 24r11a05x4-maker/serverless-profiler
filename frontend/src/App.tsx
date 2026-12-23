import React, { useCallback, useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./services/api";
import { LoginGate } from "./components/auth/LoginGate";
import { Header } from "./components/layout/Header";
import { Sidebar } from "./components/layout/Sidebar";
import { AlertsLogsPage } from "./pages/admin/AlertsLogsPage";
import { ApiAnalyticsPage } from "./pages/monitoring/ApiAnalyticsPage";
import { BottleneckDetectionPage } from "./pages/monitoring/BottleneckDetectionPage";
import { ConcurrencyPage } from "./pages/admin/ConcurrencyPage";
import { CostOptimizationPage } from "./pages/admin/CostOptimizationPage";
import { ExperimentsPage } from "./pages/admin/ExperimentsPage";
import { LiveMonitoringPage } from "./pages/monitoring/LiveMonitoringPage";
import { OverviewPage } from "./pages/admin/OverviewPage";
import { PerformancePage } from "./pages/admin/PerformancePage";
import { QueueAnalysisPage } from "./pages/admin/QueueAnalysisPage";
import { RequestHistoryPage } from "./pages/monitoring/RequestHistoryPage";
import { SettingsPage } from "./pages/admin/SettingsPage";
import { SmartCartStorePage } from "./pages/customer/SmartCartStorePage";
import { UserActivityPage } from "./pages/monitoring/UserActivityPage";
import type {
  AppSettings,
  OverviewData,
  PageId,
  RealWorkloadProfile,
  SimulationRun,
  StoreUser,
} from "./types";

const ADMIN_PROTECTED_PAGES = new Set<PageId>([
  "live-monitoring",
  "api-analytics",
  "user-activity",
  "request-history",
  "bottleneck-detection",
]);

export const App: React.FC = () => {
  const [workspaceMode, setWorkspaceMode] = useState<"store" | "admin">("store");
  const [activePage, setActivePage] = useState<PageId>("overview");
  const [mobileOpen, setMobileOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<StoreUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminAuthErr, setAdminAuthErr] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [concurrencyPreset, setConcurrencyPreset] = useState<RealWorkloadProfile | null>(null);
  const [runs, setRuns] = useState<SimulationRun[]>([]);
  const [selectedSimId, setSelectedSimId] = useState<number | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadCoreData = useCallback(async () => {
    setRefreshing(true);
    setApiError(null);
    try {
      const [ov, runList, cfg] = await Promise.all([
        api.getOverview(null, "real_user_traffic"),
        api.listSimulations(20),
        api.getSettings(),
      ]);
      setOverview(ov);
      setRuns(runList);
      setSettings(cfg);
      if (selectedSimId === null && runList.length > 0) {
        setSelectedSimId(runList[0].id);
      }
    } catch (err) {
      setApiError(
        err instanceof Error
          ? `Backend connection issue: ${err.message}`
          : "Unable to reach backend API"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedSimId]);

  useEffect(() => {
    if (getStoredToken()) {
      api
        .getMe()
        .then((user) => {
          setCurrentUser(user);
          loadCoreData();
        })
        .catch(() => {
          setStoredToken(null);
          setCurrentUser(null);
        })
        .finally(() => setAuthChecked(true));
    } else {
      setLoading(false);
      setAuthChecked(true);
    }
  }, []);

  const handleAdminLogin = async (email: string, password: string) => {
    setAdminAuthErr(null);
    try {
      const res = await api.login(email, password);
      if (res.user.role !== "admin") {
        setAdminAuthErr("This account has 'customer' role. Administrator privileges required.");
        return;
      }
      setStoredToken(res.access_token);
      setCurrentUser(res.user);
    } catch (err) {
      setAdminAuthErr(err instanceof Error ? err.message : "Admin login failed");
    }
  };

  const handleLogout = () => {
    setStoredToken(null);
    setCurrentUser(null);
    setWorkspaceMode("store");
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen admin-shell-bg flex items-center justify-center text-xs text-slate-300">
        Verifying session...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginGate
        onAuthenticated={(user) => {
          setCurrentUser(user);
          loadCoreData();
        }}
      />
    );
  }

  if (workspaceMode === "store") {
    return (
      <SmartCartStorePage
        currentUser={currentUser}
        onUserChanged={setCurrentUser}
        onOpenAdminDashboard={() => {
          loadCoreData();
          setWorkspaceMode("admin");
        }}
      />
    );
  }

  const isAdmin = currentUser?.role === "admin";
  const needsAdminGate = !isAdmin || (ADMIN_PROTECTED_PAGES.has(activePage) && !isAdmin);

  return (
    <div className="admin-shell-bg flex min-h-screen text-slate-100">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        unackAlertsCount={overview?.recent_alerts_count ?? 0}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onSwitchToStore={() => setWorkspaceMode("store")}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <Header
          activePage={activePage}
          onRefresh={() => loadCoreData()}
          refreshing={refreshing}
          onOpenMobileMenu={() => setMobileOpen(true)}
          adminUser={currentUser}
          onLogout={handleLogout}
          onOpenStore={() => setWorkspaceMode("store")}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {apiError && (
            <div className="mb-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {apiError}
            </div>
          )}

          {needsAdminGate ? (
            <div className="mx-auto mt-10 max-w-md enterprise-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Authorized Admin Access Required
                  </h2>
                  <p className="text-xs text-slate-400">
                    Real-user monitoring data is restricted to authorized administrators.
                  </p>
                </div>
              </div>

              {adminAuthErr && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {adminAuthErr}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAdminLogin(adminEmail, adminPassword);
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block text-slate-300 mb-1">Admin Email</label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080d1e] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full rounded-xl border border-white/10 bg-[#080d1e] px-3 py-2 text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 px-4 py-2.5 font-semibold text-white"
                >
                  Sign In to Admin Profiler
                </button>
              </form>
            </div>
          ) : (
            <>
              {activePage === "overview" && (
                <OverviewPage
                  data={overview}
                  loading={loading}
                  onNavigate={setActivePage}
                  onOpenStore={() => setWorkspaceMode("store")}
                />
              )}
              {activePage === "live-monitoring" && <LiveMonitoringPage />}
              {activePage === "api-analytics" && <ApiAnalyticsPage />}
              {activePage === "user-activity" && <UserActivityPage />}
              {activePage === "request-history" && <RequestHistoryPage />}
              {activePage === "bottleneck-detection" && (
                <BottleneckDetectionPage
                  onSendToConcurrency={(profile) => {
                    if (profile) setConcurrencyPreset(profile);
                    setActivePage("concurrency");
                  }}
                />
              )}
              {activePage === "performance" && (
                <PerformancePage selectedSimId={runs[0]?.id ?? selectedSimId} />
              )}
              {activePage === "concurrency" && (
                <ConcurrencyPage initialProfile={concurrencyPreset} />
              )}
              {activePage === "queue" && <QueueAnalysisPage />}
              {activePage === "experiments" && <ExperimentsPage />}
              {activePage === "cost" && <CostOptimizationPage settings={settings} />}
              {activePage === "alerts" && (
                <AlertsLogsPage onAlertsChanged={() => loadCoreData()} />
              )}
              {activePage === "settings" && (
                <SettingsPage
                  settings={settings}
                  onSettingsUpdated={setSettings}
                  onDataReset={() => loadCoreData()}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
