import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";

import {
  LayoutDashboard,
  AlertTriangle,
  ShieldCheck,
  Bell,
  BookOpen,
  Network,
  History as HistoryIcon,
  Activity,
  Menu,
  X,
  ChevronRight,
  Command,
  Settings,
  LogOut,
  CheckCheck,
  RefreshCw,
} from "lucide-react";

import NetworkTopology from "./components/NetworkTopology";
import Incidents from "./components/Incidents";
import Approvals from "./components/Approvals";
import Runbooks from "./components/Runbooks";
import History from "./components/History";
import SpotlightCard from "./components/SpotlightCard";
import AnimatedContent from "./components/AnimatedContent";
import CountUp from "./components/CountUp";
import Login from "./components/Login";
import {
  API_BASE_URL,
  apiRequest,
  formatBackendDate,
  normalizeList,
  type AutomationStatus,
  type LoginResponse,
  type NotificationItem,
} from "./lib/api";

type Page =
  | "Overview"
  | "Incidents"
  | "Approvals"
  | "Runbooks"
  | "Network Lab"
  | "History";

type OverviewIncident = {
  incident_id: string;
  summary: string;
  affected_device: string | null;
  severity: string | null;
  incident_category: string;
  status: string;
  created_at: string;
};

type OverviewPendingApproval = {
  approval_request_id: number;
  incident_id: string;
  summary: string;
  affected_device: string | null;
  severity: string | null;
  assigned_role: string;
  current_level: number;
};

type OverviewRunbook = {
  id: string;
  status: string;
};

const navigation = [
  { name: "Overview", icon: LayoutDashboard, number: "01" },
  { name: "Incidents", icon: AlertTriangle, number: "02" },
  { name: "Approvals", icon: ShieldCheck, number: "03" },
  { name: "Runbooks", icon: BookOpen, number: "04" },
  { name: "Network Lab", icon: Network, number: "05" },
  { name: "History", icon: HistoryIcon, number: "06" },
] as const;

function App() {
  // Authentication state: token stays in memory.
  const [auth, setAuth] = useState<LoginResponse | null>(null);
  const [sessionNotice, setSessionNotice] = useState("");

  const [activePage, setActivePage] = useState<Page>("Overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [dismissedTimeoutIds, setDismissedTimeoutIds] = useState<number[]>([]);
  const [dismissedWaitingIds, setDismissedWaitingIds] = useState<number[]>([]);
  const [selectedApprovalId, setSelectedApprovalId] = useState<number | null>(
    null
  );

  // Real backend Overview & Notification state
  const [incidents, setIncidents] = useState<OverviewIncident[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<
    OverviewPendingApproval[]
  >([]);
  const [runbooks, setRunbooks] = useState<OverviewRunbook[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [automationStatus, setAutomationStatus] = useState<AutomationStatus>({
    is_paused: false,
    pause_reason: null,
    updated_by: null,
    updated_at: null,
  });
  const [backendHealthy, setBackendHealthy] = useState<boolean | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState("");

  // Automation pause/resume modal state (Super Admin only)
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState("");
  const [automationActionLoading, setAutomationActionLoading] = useState(false);
  const [automationActionError, setAutomationActionError] = useState("");
  const [markingNotificationId, setMarkingNotificationId] = useState<
    number | null
  >(null);

  const handleUnauthorized = useCallback(() => {
    setAuth(null);
    setSelectedApprovalId(null);
    setMobileMenuOpen(false);
    setShowNotificationsModal(false);
    setActivePage("Overview");
    setSessionNotice(
      "Your session expired or became invalid. Please sign in again."
    );
  }, []);

  const fetchDashboardSnapshot = useCallback(
    async (token: string) => {
      const [
        incidentsRes,
        pendingRes,
        runbooksRes,
        notificationsRes,
        automationRes,
        healthRes,
      ] = await Promise.all([
        apiRequest<unknown>("/incidents/", token, {}, handleUnauthorized),
        apiRequest<unknown>(
          "/approvals/pending",
          token,
          {},
          handleUnauthorized
        ),
        apiRequest<unknown>("/runbooks", token, {}, handleUnauthorized),
        apiRequest<unknown>(
          "/approvals/notifications",
          token,
          {},
          handleUnauthorized
        ),
        apiRequest<AutomationStatus>(
          "/automation/status",
          token,
          {},
          handleUnauthorized
        ),
        fetch(`${API_BASE_URL}/health`)
          .then((res) => res.ok)
          .catch(() => false),
      ]);

      return {
        incList: normalizeList<OverviewIncident>(incidentsRes),
        pendingList: normalizeList<OverviewPendingApproval>(pendingRes),
        rbList: normalizeList<OverviewRunbook>(runbooksRes),
        notifList: normalizeList<NotificationItem>(notificationsRes),
        automationRes,
        healthRes,
      };
    },
    [handleUnauthorized]
  );

  const loadDashboardData = useCallback(
    async (token: string) => {
      setOverviewLoading(true);
      setOverviewError("");

      try {
        const snapshot = await fetchDashboardSnapshot(token);
        setIncidents(snapshot.incList);
        setPendingApprovals(snapshot.pendingList);
        setRunbooks(snapshot.rbList);
        setNotifications(snapshot.notifList);
        setAutomationStatus(snapshot.automationRes);
        setBackendHealthy(snapshot.healthRes);
      } catch (error) {
        setBackendHealthy(false);
        setOverviewError(
          error instanceof Error
            ? error.message
            : "Unable to load dashboard data from NerveNet."
        );
      } finally {
        setOverviewLoading(false);
      }
    },
    [fetchDashboardSnapshot]
  );

  // Called after successful backend login.
  const handleLogin = (data: LoginResponse) => {
    setSessionNotice("");
    setAuth(data);
    setActivePage("Overview");
    void loadDashboardData(data.access_token);
  };

  // Logout and clear the in-memory authentication token.
  const handleLogout = () => {
    setAuth(null);
    setSessionNotice("");
    setSelectedApprovalId(null);
    setMobileMenuOpen(false);
    setShowNotificationsModal(false);
    setIncidents([]);
    setPendingApprovals([]);
    setRunbooks([]);
    setNotifications([]);
    setActivePage("Overview");
  };

  useEffect(() => {
    if (!auth) return;
    let active = true;
    const syncDashboard = () => {
      fetchDashboardSnapshot(auth.access_token)
        .then((snapshot) => {
          if (!active) return;
          setIncidents(snapshot.incList);
          setPendingApprovals(snapshot.pendingList);
          setRunbooks(snapshot.rbList);
          setNotifications(snapshot.notifList);
          setAutomationStatus(snapshot.automationRes);
          setBackendHealthy(snapshot.healthRes);
          setOverviewError("");
        })
        .catch((error) => {
          if (!active) return;
          setBackendHealthy(false);
          setOverviewError(
            error instanceof Error
              ? error.message
              : "Unable to load dashboard data from NerveNet."
          );
        });
    };

    syncDashboard();
    const interval = window.setInterval(syncDashboard, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [auth, activePage, fetchDashboardSnapshot]);

  const unreadNotifications = useMemo(
    () => notifications.filter((item) => !item.is_read),
    [notifications]
  );

  const activeFinalTimeoutAlert = useMemo(
    () =>
      notifications.find(
        (item) =>
          !item.is_read &&
          (item.notification_type === "FINAL_APPROVAL_TIMEOUT" ||
            item.notification_type === "EMERGENCY_RECOVERY_RESOLVED" ||
            item.notification_type === "EMERGENCY_RECOVERY_FAILED") &&
          !dismissedTimeoutIds.includes(item.notification_id)
      ) ?? null,
    [notifications, dismissedTimeoutIds]
  );

  const activeWaitingAlert = useMemo(
    () =>
      notifications.find(
        (item) =>
          !item.is_read &&
          item.approval_status === "WAITING" &&
          (item.notification_type === "NEW_APPROVAL_REQUEST" ||
            item.notification_type === "APPROVAL_ESCALATED") &&
          !dismissedWaitingIds.includes(item.notification_id)
      ) ?? null,
    [notifications, dismissedWaitingIds]
  );

  const criticalCount = useMemo(
    () =>
      incidents.filter((item) => item.incident_category === "Critical").length,
    [incidents]
  );

  const nonCriticalCount = useMemo(
    () =>
      incidents.filter((item) => item.incident_category === "Non-Critical")
        .length,
    [incidents]
  );

  const activeRunbooksCount = useMemo(
    () =>
      runbooks.filter(
        (rb) => rb.status.toLowerCase() === "active"
      ).length,
    [runbooks]
  );

  const recentIncidents = useMemo(() => incidents.slice(0, 5), [incidents]);

  // Show login until authentication succeeds.
  if (!auth) {
    return <Login onLogin={handleLogin} sessionNotice={sessionNotice} />;
  }

  const isSuperAdmin = auth.user.role === "SUPER_ADMIN";

  const handleNavigation = (page: Page) => {
    if (page === "Approvals") {
      setSelectedApprovalId(null);
    }
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const openPendingApprovals = (approvalId?: number) => {
    setSelectedApprovalId(approvalId ?? null);
    setShowNotificationsModal(false);
    handleNavigation("Approvals");
  };

  const markNotificationRead = async (notificationId: number) => {
    setMarkingNotificationId(notificationId);
    try {
      await apiRequest(
        `/approvals/notifications/${notificationId}/read`,
        auth.access_token,
        { method: "POST" },
        handleUnauthorized
      );
      setNotifications((current) =>
        current.map((item) =>
          item.notification_id === notificationId
            ? { ...item, is_read: true }
            : item
        )
      );
    } catch (error) {
      setOverviewError(
        error instanceof Error
          ? error.message
          : "Unable to mark notification as read."
      );
    } finally {
      setMarkingNotificationId(null);
    }
  };

  const handleToggleAutomation = async () => {
    if (!isSuperAdmin || automationActionLoading) return;

    if (!automationStatus.is_paused) {
      setPauseReason("");
      setAutomationActionError("");
      setPauseModalOpen(true);
      return;
    }

    setAutomationActionLoading(true);
    setAutomationActionError("");
    try {
      await apiRequest(
        "/automation/resume",
        auth.access_token,
        { method: "POST" },
        handleUnauthorized
      );
      await loadDashboardData(auth.access_token);
    } catch (error) {
      setOverviewError(
        error instanceof Error
          ? error.message
          : "Unable to resume automation."
      );
    } finally {
      setAutomationActionLoading(false);
    }
  };

  const submitPauseAutomation = async () => {
    if (!isSuperAdmin || automationActionLoading) return;
    if (pauseReason.trim().length < 3) {
      setAutomationActionError(
        "Please provide a pause reason (at least 3 characters)."
      );
      return;
    }

    setAutomationActionLoading(true);
    setAutomationActionError("");
    try {
      await apiRequest(
        "/automation/pause",
        auth.access_token,
        {
          method: "POST",
          body: JSON.stringify({ reason: pauseReason.trim() }),
        },
        handleUnauthorized
      );
      setPauseModalOpen(false);
      setPauseReason("");
      await loadDashboardData(auth.access_token);
    } catch (error) {
      setAutomationActionError(
        error instanceof Error
          ? error.message
          : "Unable to pause automation."
      );
    } finally {
      setAutomationActionLoading(false);
    }
  };

  const acknowledgeFinalTimeout = async (
    item: NotificationItem,
    navigateToRequest = false
  ) => {
    setDismissedTimeoutIds((prev) => [...prev, item.notification_id]);
    await markNotificationRead(item.notification_id);
    if (navigateToRequest) {
      openPendingApprovals(item.approval_request_id);
    }
  };

  const acknowledgeWaitingAlert = async (
    item: NotificationItem,
    navigateToRequest = false
  ) => {
    setDismissedWaitingIds((prev) => [...prev, item.notification_id]);
    await markNotificationRead(item.notification_id);
    if (navigateToRequest) {
      openPendingApprovals(item.approval_request_id);
    }
  };

  // SIDEBAR CONTENT
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full min-h-0">
      {/* BRAND */}
      <div className="px-5 pt-6 pb-7 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="relative w-12 h-12 shrink-0 rounded-2xl bg-[#713A30]/80 border border-[#8B493B] flex items-center justify-center shadow-lg shadow-black/20"
          >
            <span className="text-2xl font-black text-white">N</span>
            <span
              className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-[3px] border-[#202224] ${
                backendHealthy === false ? "bg-red-400" : "bg-emerald-400"
              }`}
            />
          </motion.div>

          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-wide text-white">
              NerveNet
            </h1>
            <p className="text-[10px] uppercase tracking-[0.18em] text-gray-400 mt-1">
              Autonomous IT Operations
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.035] border border-white/[0.06]">
          <Command size={14} className="text-[#C28A7C]" />
          <span className="text-xs text-gray-300">Operations Workspace</span>
          <span className="ml-auto text-[10px] text-emerald-300">LIVE</span>
        </div>
      </div>

      {/* NAVIGATION */}
      <nav className="flex-1 px-3 py-6 space-y-2 overflow-y-auto">
        <div className="flex items-center justify-between px-3 mb-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-semibold">
            Workspace
          </p>
          <span className="text-[10px] text-gray-600">06 PAGES</span>
        </div>

        {navigation.map((item) => {
          const isActive = activePage === item.name;
          const Icon = item.icon;

          return (
            <motion.button
              type="button"
              key={item.name}
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handleNavigation(item.name)}
              aria-current={isActive ? "page" : undefined}
              className={`glass-nav-item relative w-full flex items-center gap-3 px-3.5 py-3.5 rounded-xl text-sm overflow-hidden transition-colors ${
                isActive
                  ? "glass-nav-active text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="active-navigation"
                  className="absolute inset-0 rounded-xl bg-[#713A30]/30"
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 32,
                  }}
                />
              )}

              <Icon
                size={19}
                strokeWidth={isActive ? 2.1 : 1.7}
                className={`relative z-10 shrink-0 ${
                  isActive ? "text-[#C28A7C]" : ""
                }`}
              />

              <span className="relative z-10 font-medium flex-1 text-left">
                {item.name}
              </span>

              {item.name === "Approvals" && pendingApprovals.length > 0 && (
                <span className="relative z-10 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#713A30] border border-[#8B493B] text-white">
                  {pendingApprovals.length}
                </span>
              )}

              <span
                className={`relative z-10 text-[10px] ${
                  isActive ? "text-[#C28A7C]" : "text-gray-600"
                }`}
              >
                {item.number}
              </span>

              {isActive && (
                <motion.span
                  layoutId="active-navigation-dot"
                  className="relative z-10 w-1.5 h-1.5 rounded-full bg-[#C28A7C]"
                />
              )}
            </motion.button>
          );
        })}

        <div className="pt-5 mt-5 border-t border-white/[0.07]">
          <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-semibold px-3 mb-3">
            Role Access
          </p>

          <div className="px-3 py-3 flex items-center gap-3 text-gray-300">
            <Settings size={17} className="text-[#C28A7C] shrink-0" />
            <span className="text-xs break-all">{auth.user.role}</span>
          </div>
        </div>
      </nav>

      {/* SYSTEM STATUS */}
      <div className="p-4 border-t border-white/[0.08]">
        <div className="rounded-xl p-4 bg-white/[0.045] border border-white/[0.08] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-[#C28A7C]" />
              <span className="text-sm font-semibold text-white">
                {backendHealthy === false ? "Backend Offline" : "System Online"}
              </span>
            </div>

            <span
              className={`w-2 h-2 rounded-full ${
                backendHealthy === false ? "bg-red-400" : "bg-emerald-400"
              }`}
            />
          </div>

          <p className="text-xs text-gray-400 mt-2">
            {automationStatus.is_paused
              ? "Automation paused by Super Admin"
              : "Backend escalation worker active"}
          </p>

          <div className="h-1 rounded-full bg-white/10 mt-4 overflow-hidden">
            <div
              className={`h-full w-full rounded-full ${
                backendHealthy === false ? "bg-red-500/70" : "bg-[#713A30]"
              }`}
            />
          </div>
        </div>

        <div className="flex justify-between items-center mt-5 px-1">
          <p className="text-[10px] text-gray-500">NerveNet © 2026</p>
          <span className="text-[10px] text-gray-600">v1.0.0</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#292B2D] text-[#F3F1ED] flex relative">
      {/* FINAL APPROVAL TIMEOUT — 2-LINE ATTENTION NEEDED POPUP */}
      <AnimatePresence>
        {activeFinalTimeoutAlert && (
          <motion.div
            className="fixed inset-0 z-[220] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {(() => {
              const alertType = activeFinalTimeoutAlert.notification_type;
              const isResolved = alertType === "EMERGENCY_RECOVERY_RESOLVED";
              const isFailed = alertType === "EMERGENCY_RECOVERY_FAILED";

              return (
                <motion.div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="attention-needed-popup-title"
                  initial={{ opacity: 0, y: 20, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.96 }}
                  transition={{ duration: 0.25 }}
                  className={`w-full max-w-lg rounded-2xl bg-[#292B2D] shadow-2xl overflow-hidden border ${
                    isResolved ? "border-emerald-500/45" : "border-red-500/45"
                  }`}
                >
                  <div className="p-6 border-b border-white/10 flex items-start gap-4">
                    <div
                      className={`w-12 h-12 shrink-0 rounded-xl border flex items-center justify-center ${
                        isResolved
                          ? "bg-emerald-500/15 border-emerald-500/35"
                          : "bg-red-500/15 border-red-500/35"
                      }`}
                    >
                      <AlertTriangle
                        size={24}
                        className={isResolved ? "text-emerald-300" : "text-red-300"}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-xs uppercase tracking-widest font-semibold ${
                          isResolved ? "text-emerald-300" : "text-red-300"
                        }`}
                      >
                        {isResolved
                          ? "All 4 Levels Timed Out · Autonomous Recovery"
                          : isFailed
                          ? "All 4 Levels Timed Out · Emergency Escalation"
                          : "Final Escalation Expired"}{" "}
                        · Request #{activeFinalTimeoutAlert.approval_request_id}
                      </p>
                      <h2
                        id="attention-needed-popup-title"
                        className="text-xl font-bold text-white mt-1"
                      >
                        {isResolved
                          ? "Status: Resolved (Autonomous Emergency Recovery)"
                          : isFailed
                          ? "Status: Recovery Failed"
                          : "Status: Needs Attention"}
                      </h2>
                    </div>
                  </div>

                  <div className="p-6 space-y-2 text-sm leading-relaxed">
                    {isResolved ? (
                      <>
                        <p className="text-gray-100 font-medium">
                          All 4 approval levels (including System Manager) timed out without a human response, activating Autonomous Emergency Recovery.
                        </p>
                        <p className="text-emerald-200">
                          A safe, pre-approved Knowledge Base recovery procedure executed automatically and passed verification — incident is now Resolved.
                        </p>
                      </>
                    ) : isFailed ? (
                      <>
                        <p className="text-gray-100 font-medium">
                          All 4 approval levels timed out and Autonomous Emergency Recovery ran the selected Knowledge Base procedure, but verification failed.
                        </p>
                        <p className="text-red-200">
                          Status is now Recovery Failed — dangerous retries were blocked and the Emergency Response Team has been notified.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-gray-100 font-medium">
                          All 4 approval hierarchy levels expired with no response, and Autonomous Emergency Recovery found no safe, pre-approved Knowledge Base procedure.
                        </p>
                        <p className="text-red-200">
                          Dangerous operations were blocked to protect company data, Emergency Response Team was notified, and status is Needs Attention.
                        </p>
                      </>
                    )}
                    <p className="text-xs text-gray-400 pt-2 border-t border-white/10">
                      {activeFinalTimeoutAlert.message}
                    </p>
                  </div>

              <div className="p-5 border-t border-white/10 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() =>
                    void acknowledgeFinalTimeout(activeFinalTimeoutAlert, false)
                  }
                  className="flex-1 px-4 py-3 rounded-xl bg-white/[0.06] border border-white/10 text-gray-200 hover:bg-white/[0.12] transition font-semibold text-sm"
                >
                  Acknowledge
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void acknowledgeFinalTimeout(activeFinalTimeoutAlert, true)
                  }
                  className="flex-1 px-4 py-3 rounded-xl bg-[#713A30] border border-[#8B493B] text-white font-semibold hover:bg-[#8B493B] transition text-sm"
                >
                  Inspect Incident & Request
                </button>
              </div>
            </motion.div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* NEW CRITICAL / ESCALATED APPROVAL POPUP */}
      <AnimatePresence>
        {!activeFinalTimeoutAlert && activeWaitingAlert && (
          <motion.div
            className="fixed inset-0 z-[210] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="waiting-approval-popup-title"
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-lg rounded-2xl bg-[#292B2D] border border-[#8B493B]/60 shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-white/10 flex items-start gap-4">
                <div className="w-12 h-12 shrink-0 rounded-xl bg-[#713A30]/35 border border-[#8B493B]/50 flex items-center justify-center">
                  <ShieldCheck size={24} className="text-[#E0B2A7]" />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-xs uppercase tracking-widest text-[#C28A7C] font-semibold">
                    Human Approval Required ·{" "}
                    {activeWaitingAlert.incident_id ||
                      `Request #${activeWaitingAlert.approval_request_id}`}
                  </p>
                  <h2
                    id="waiting-approval-popup-title"
                    className="text-xl font-bold text-white mt-1"
                  >
                    Critical Error Detected
                  </h2>
                </div>
              </div>

              <div className="p-6 space-y-2 text-sm leading-relaxed">
                <p className="text-gray-100 font-medium">
                  {activeWaitingAlert.message}
                </p>
                <p className="text-gray-300">
                  Go to the Approval section to inspect full details and Accept
                  or Reject before the Level{" "}
                  {activeWaitingAlert.current_level ?? "-"} deadline
                  {activeWaitingAlert.deadline
                    ? ` (${formatBackendDate(activeWaitingAlert.deadline)})`
                    : ""}
                  .
                </p>
              </div>

              <div className="p-5 border-t border-white/10 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() =>
                    void acknowledgeWaitingAlert(activeWaitingAlert, false)
                  }
                  className="flex-1 px-4 py-3 rounded-xl bg-white/[0.06] border border-white/10 text-gray-200 hover:bg-white/[0.12] transition font-semibold text-sm"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void acknowledgeWaitingAlert(activeWaitingAlert, true)
                  }
                  className="flex-1 px-4 py-3 rounded-xl bg-[#713A30] border border-[#8B493B] text-white font-semibold hover:bg-[#8B493B] transition text-sm"
                >
                  Go to Approval Section
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* NOTIFICATIONS & PENDING APPROVALS MODAL */}
      <AnimatePresence>
        {showNotificationsModal && (
          <motion.div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowNotificationsModal(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="NerveNet Notifications"
              initial={{ opacity: 0, y: 25, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 25, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl rounded-2xl bg-[#292B2D] border border-[#8B493B]/50 shadow-2xl overflow-hidden"
            >
              <div className="p-5 sm:p-6 border-b border-white/10">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 shrink-0 rounded-xl bg-[#713A30]/30 border border-[#8B493B]/40 flex items-center justify-center">
                    <Bell size={23} className="text-[#E0B2A7]" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs uppercase tracking-widest text-[#C28A7C] font-semibold">
                      NerveNet Notifications
                    </p>

                    <h2 className="text-xl font-bold text-white mt-1">
                      Alerts & Approval Updates
                    </h2>

                    <p className="text-sm text-gray-400 mt-2">
                      Unread notifications:{" "}
                      <span className="text-[#E0B2A7] font-bold">
                        {unreadNotifications.length}
                      </span>{" "}
                      · Pending approvals:{" "}
                      <span className="text-[#E0B2A7] font-bold">
                        {pendingApprovals.length}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void loadDashboardData(auth.access_token)
                    }
                    aria-label="Refresh notifications"
                    title="Refresh notifications"
                    className="w-9 h-9 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-gray-300 hover:text-white hover:bg-white/[0.12] transition"
                  >
                    <RefreshCw
                      size={16}
                      className={overviewLoading ? "animate-spin" : ""}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowNotificationsModal(false)}
                    aria-label="Close notifications"
                    className="text-gray-400 hover:text-white p-1"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-3 max-h-[50vh] overflow-y-auto">
                {notifications.length > 0 ? (
                  notifications.map((item) => (
                    <div
                      key={item.notification_id}
                      className={`p-4 rounded-xl border transition ${
                        item.is_read
                          ? "bg-white/[0.025] border-white/[0.06] opacity-75"
                          : "bg-white/[0.05] border-[#8B493B]/45"
                      }`}
                    >
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <span className="text-[11px] uppercase tracking-wider text-[#C28A7C] font-semibold">
                          {item.notification_type.replace(/_/g, " ")}
                        </span>

                        <span className="text-[11px] text-gray-400">
                          {formatBackendDate(item.created_at)}
                        </span>
                      </div>

                      <p className="text-sm text-white mt-2 leading-relaxed">
                        {item.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t border-white/[0.06]">
                        <span className="text-xs text-gray-400">
                          Role: {item.recipient_role} · Request #
                          {item.approval_request_id}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openPendingApprovals(item.approval_request_id)
                            }
                            className="text-xs px-3 py-1.5 rounded-lg bg-[#713A30]/75 border border-[#8B493B]/60 text-white hover:bg-[#8B493B] transition"
                          >
                            Open Request
                          </button>

                          {!item.is_read ? (
                            <button
                              type="button"
                              disabled={
                                markingNotificationId === item.notification_id
                              }
                              onClick={() =>
                                void markNotificationRead(item.notification_id)
                              }
                              className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/10 text-gray-200 hover:bg-white/[0.12] disabled:opacity-50 transition inline-flex items-center gap-1"
                            >
                              <CheckCheck size={13} />
                              {markingNotificationId === item.notification_id
                                ? "Marking..."
                                : "Mark Read"}
                            </button>
                          ) : (
                            <span className="text-[11px] text-emerald-300">
                              Read
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8">
                    <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mx-auto text-[#C28A7C]">
                      <Bell size={20} />
                    </div>
                    <p className="text-sm font-semibold text-white mt-3">
                      No notifications found
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      Approval assignments, escalations, and timeouts for your
                      role will appear here.
                    </p>
                  </div>
                )}
              </div>

              <div className="p-5 border-t border-white/10 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => setShowNotificationsModal(false)}
                  className="flex-1 px-4 py-3 rounded-xl bg-white/[0.06] border border-white/10 text-gray-300 hover:bg-white/[0.12] transition"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={() => openPendingApprovals()}
                  className="flex-1 px-4 py-3 rounded-xl bg-[#713A30] border border-[#8B493B] text-white font-semibold hover:bg-[#8B493B] transition"
                >
                  Go to Approval Center
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PAUSE AUTOMATION MODAL (SUPER ADMIN) */}
      <AnimatePresence>
        {pauseModalOpen && (
          <motion.div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !automationActionLoading && setPauseModalOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Pause Automation"
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md glass-modal rounded-2xl p-6 text-white"
            >
              <h2 className="text-xl font-bold">Pause Global Automation</h2>
              <p className="text-sm text-gray-300 mt-2">
                Pausing automation halts all automatic and runbook executions
                across NerveNet until resumed by a Super Admin.
              </p>

              <div className="mt-4">
                <label
                  htmlFor="pause-reason"
                  className="text-sm font-semibold text-white block mb-2"
                >
                  Pause reason *
                </label>
                <textarea
                  id="pause-reason"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Explain why automation is being paused..."
                  className="w-full bg-[#202224]/70 border border-white/[0.12] rounded-xl p-3 text-sm text-white placeholder:text-gray-500 outline-none focus:border-[#C28A7C]"
                />
              </div>

              {automationActionError && (
                <div className="mt-3 rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-300">
                  {automationActionError}
                </div>
              )}

              <div className="flex gap-3 mt-5">
                <button
                  type="button"
                  disabled={automationActionLoading}
                  onClick={() => setPauseModalOpen(false)}
                  className="flex-1 rounded-xl bg-[#36393A] border border-white/10 py-3 text-sm font-semibold hover:bg-[#454849] transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    automationActionLoading || pauseReason.trim().length < 3
                  }
                  onClick={() => void submitPauseAutomation()}
                  className="flex-1 rounded-xl bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-40 py-3 text-sm font-semibold transition"
                >
                  {automationActionLoading ? "Pausing..." : "Confirm Pause"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex w-[278px] shrink-0 p-3">
        <div className="glass-sidebar rounded-2xl w-full h-[calc(100vh-24px)] sticky top-3 flex flex-col overflow-hidden">
          {renderSidebarContent()}
        </div>
      </aside>

      {/* MOBILE SIDEBAR */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-[#202224]/80 backdrop-blur-md md:hidden"
            />

            <motion.aside
              initial={{ x: "-100%", opacity: 0.8 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "-100%", opacity: 0.8 }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 30,
              }}
              className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] glass-sidebar rounded-r-2xl flex flex-col md:hidden"
            >
              <div className="absolute top-5 right-4 z-20">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-9 h-9 rounded-xl bg-white/[0.07] border border-white/10 text-white hover:bg-white/[0.14] flex items-center justify-center transition"
                >
                  <X size={18} />
                </button>
              </div>

              {renderSidebarContent()}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* MAIN CONTENT */}
      <main className="flex-1 min-w-0 min-h-screen overflow-y-auto">
        {/* HEADER */}
        <header className="sticky top-0 z-30 px-4 sm:px-6 lg:px-8 pt-3">
          <div className="glass-header rounded-2xl min-h-[76px] px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="md:hidden w-10 h-10 shrink-0 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center hover:bg-white/[0.12] transition"
              >
                <Menu size={21} />
              </button>

              <div className="min-w-0">
                <p className="text-[11px] text-gray-400 truncate">
                  NerveNet / Workspace / {activePage}
                </p>

                <h2 className="text-lg sm:text-xl font-semibold mt-1 truncate">
                  {activePage}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {/* NOTIFICATION BELL */}
              <button
                type="button"
                onClick={() => setShowNotificationsModal(true)}
                title="Notifications"
                aria-label="Open notifications"
                className="relative w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-gray-300 hover:text-white hover:bg-[#713A30]/70 transition"
              >
                <Bell size={18} />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#8B493B] border border-[#202224] text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {/* LOGGED-IN USER */}
              <div className="hidden sm:block text-right">
                <p className="text-sm font-semibold text-white">
                  {auth.user.username}
                </p>
                <p className="text-xs text-gray-400">{auth.user.role}</p>
              </div>

              <div className="w-10 h-10 rounded-xl bg-[#713A30]/80 border border-[#8B493B] flex items-center justify-center font-bold text-sm shadow-lg shadow-black/10">
                {auth.user.username.slice(0, 2).toUpperCase()}
              </div>

              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                aria-label="Logout"
                className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-gray-300 hover:text-white hover:bg-[#713A30] transition"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <div className="p-4 sm:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{
                duration: 0.25,
                ease: "easeInOut",
              }}
            >
              <AnimatedContent
                trigger="mount"
                distance={25}
                direction="vertical"
                duration={0.6}
                ease="power3.out"
                initialOpacity={0}
                animateOpacity={true}
                scale={0.99}
                blur={0}
                once={true}
              >
                {/* OVERVIEW */}
                {activePage === "Overview" && (
                  <div className="space-y-6 sm:space-y-8">
                    {/* PAGE HEADER */}
                    <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-[#C28A7C] font-semibold mb-2">
                          Command Center
                        </p>

                        <h1 className="text-2xl sm:text-3xl font-bold">
                          Operations Overview
                        </h1>

                        <p className="text-sm sm:text-base text-gray-300 mt-2">
                          Live incident counts, approval queue, and controlled
                          automation status from NerveNet.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <Button
                          onClick={() =>
                            void loadDashboardData(auth.access_token)
                          }
                          disabled={overviewLoading}
                          className="border border-white/10 bg-white/[0.06] hover:bg-white/[0.12] text-white"
                        >
                          {overviewLoading ? "Refreshing..." : "Refresh Data"}
                        </Button>

                        {isSuperAdmin && (
                          <Button
                            onClick={() => void handleToggleAutomation()}
                            disabled={automationActionLoading}
                            className={`border border-white/10 ${
                              automationStatus.is_paused
                                ? "bg-[#858987]/30 hover:bg-[#858987]/40"
                                : "bg-[#713A30]/80 hover:bg-[#713A30]"
                            } text-white backdrop-blur-lg`}
                          >
                            {automationStatus.is_paused
                              ? "Resume Automation"
                              : "Pause Automation"}
                          </Button>
                        )}
                      </div>
                    </section>

                    {overviewError && (
                      <section className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">
                        {overviewError}
                      </section>
                    )}

                    {/* AUTOMATION STATUS */}
                    <section className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-white">
                      <div>
                        <p className="text-xs font-semibold tracking-[0.18em] text-gray-400">
                          AUTONOMOUS OPERATIONS
                        </p>

                        <h2 className="text-xl sm:text-2xl font-bold mt-2">
                          {automationStatus.is_paused
                            ? "Automation Paused"
                            : "Monitoring & Escalation Active"}
                        </h2>

                        <p className="text-sm text-gray-300 mt-2">
                          {automationStatus.is_paused
                            ? `Automation is paused${
                                automationStatus.pause_reason
                                  ? `: ${automationStatus.pause_reason}`
                                  : "."
                              }`
                            : "Policy-controlled automation is enabled. Critical incidents still require human approval."}
                        </p>

                        {automationStatus.updated_by && (
                          <p className="text-xs text-gray-400 mt-2">
                            Last updated by {automationStatus.updated_by}
                            {automationStatus.updated_at
                              ? ` · ${formatBackendDate(
                                  automationStatus.updated_at
                                )}`
                              : ""}
                          </p>
                        )}
                      </div>

                      <div className="w-14 h-14 rounded-2xl bg-[#713A30]/25 border border-[#8B493B]/30 flex items-center justify-center text-3xl text-[#C28A7C] shrink-0">
                        {automationStatus.is_paused ? "Ⅱ" : "◉"}
                      </div>
                    </section>

                    {/* STATISTICS */}
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 sm:gap-5">
                      {[
                        {
                          title: "Total Incidents",
                          value: incidents.length,
                          detail: "Recorded in database",
                          icon: AlertTriangle,
                        },
                        {
                          title: "Critical Incidents",
                          value: criticalCount,
                          detail: "Human approval required",
                          icon: Activity,
                        },
                        {
                          title: "Non-Critical",
                          value: nonCriticalCount,
                          detail: "Policy-controlled eligibility",
                          icon: ShieldCheck,
                        },
                        {
                          title: "Pending Approvals",
                          value: pendingApprovals.length,
                          detail: isSuperAdmin
                            ? "Active across all levels"
                            : `Assigned to ${auth.user.role}`,
                          icon: Bell,
                        },
                        {
                          title: "Active Runbooks",
                          value: activeRunbooksCount,
                          detail: "Loaded from backend & YAML",
                          icon: BookOpen,
                        },
                      ].map((stat) => {
                        const Icon = stat.icon;

                        return (
                          <SpotlightCard
                            key={stat.title}
                            className="glass-card text-white rounded-2xl p-5 transition-transform duration-300 hover:-translate-y-1"
                          >
                            <div className="flex justify-between items-center gap-2">
                              <p className="text-sm font-medium text-gray-300">
                                {stat.title}
                              </p>

                              <div className="w-9 h-9 rounded-xl bg-[#713A30]/25 border border-[#8B493B]/25 flex items-center justify-center text-[#C28A7C]">
                                <Icon size={19} strokeWidth={1.8} />
                              </div>
                            </div>

                            <CountUp
                              to={stat.value}
                              prefix={stat.value < 10 ? "0" : ""}
                              duration={1.0}
                              easing="easeOut"
                              trigger="view"
                              className="block text-3xl font-bold mt-4"
                            />

                            <p className="text-xs mt-2 text-gray-400">
                              {stat.detail}
                            </p>
                          </SpotlightCard>
                        );
                      })}
                    </section>

                    {/* RECENT INCIDENTS */}
                    <section className="glass-card rounded-2xl p-5 sm:p-6 text-white">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                        <div>
                          <h2 className="text-lg font-bold">
                            Recent Incidents
                          </h2>

                          <p className="text-sm text-gray-400 mt-1">
                            Latest incidents retrieved from the NerveNet backend
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleNavigation("Incidents")}
                          className="text-sm font-semibold text-[#C28A7C] hover:text-white transition self-start inline-flex items-center gap-1"
                        >
                          View all
                          <ChevronRight size={16} />
                        </button>
                      </div>

                      {recentIncidents.length > 0 ? (
                        <div className="space-y-3">
                          {recentIncidents.map((incident) => (
                            <div
                              key={incident.incident_id}
                              className="bg-white/[0.045] border border-white/[0.08] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-white/[0.075] transition"
                            >
                              <div>
                                <p className="text-xs text-gray-400">
                                  {incident.incident_id} ·{" "}
                                  {incident.affected_device || "Unknown device"}
                                </p>

                                <h3 className="font-semibold mt-1">
                                  {incident.summary}
                                </h3>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-sm">
                                <span className="bg-[#713A30]/30 border border-[#8B493B]/35 text-[#E0B2A7] px-3 py-1 rounded-full text-xs font-semibold uppercase">
                                  {incident.severity || "unknown"}
                                </span>

                                <span
                                  className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                                    incident.incident_category === "Critical"
                                      ? "bg-red-500/10 border-red-500/30 text-red-300"
                                      : incident.incident_category ===
                                        "Non-Critical"
                                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                                      : "bg-gray-500/10 border-gray-500/30 text-gray-300"
                                  }`}
                                >
                                  {incident.incident_category}
                                </span>

                                <span className="text-gray-300">
                                  {incident.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-400 py-6 text-center">
                          {overviewLoading
                            ? "Loading recent incidents..."
                            : "No incidents recorded in the database."}
                        </p>
                      )}
                    </section>

                    {/* SAFETY NOTICE */}
                    <section className="glass-card rounded-xl p-5">
                      <div className="flex gap-3">
                        <ShieldCheck
                          size={22}
                          className="shrink-0 text-[#C28A7C]"
                        />

                        <div>
                          <h3 className="font-semibold">
                            Controlled Automation
                          </h3>

                          <p className="text-sm text-gray-300 mt-1">
                            NerveNet enforces backend role-based authorization,
                            4-level approval escalation, and policy-validated
                            runbooks. Critical incidents require human approval
                            and post-repair verification.
                          </p>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* INCIDENTS */}
                {activePage === "Incidents" && (
                  <Incidents
                    accessToken={auth.access_token}
                    userRole={auth.user.role}
                    onUnauthorized={handleUnauthorized}
                    onNavigateToApprovals={(approvalId) =>
                      openPendingApprovals(approvalId)
                    }
                    onDataChanged={() =>
                      void loadDashboardData(auth.access_token)
                    }
                  />
                )}

                {/* APPROVALS */}
                {activePage === "Approvals" && (
                  <Approvals
                    selectedApprovalId={selectedApprovalId}
                    accessToken={auth.access_token}
                    userRole={auth.user.role}
                    onUnauthorized={handleUnauthorized}
                    onDataChanged={() =>
                      void loadDashboardData(auth.access_token)
                    }
                  />
                )}

                {/* RUNBOOKS */}
                {activePage === "Runbooks" && (
                  <Runbooks
                    accessToken={auth.access_token}
                    userRole={auth.user.role}
                    onUnauthorized={handleUnauthorized}
                    onDataChanged={() =>
                      void loadDashboardData(auth.access_token)
                    }
                  />
                )}

                {/* NETWORK LAB */}
                {activePage === "Network Lab" && (
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-[#C28A7C] font-semibold mb-2">
                        Infrastructure
                      </p>

                      <h1 className="text-2xl font-bold">
                        Network Topology Lab
                      </h1>

                      <p className="text-gray-300 mt-2">
                        Device inventory and status derived from NerveNet
                        backend records and topology probes.
                      </p>
                    </div>

                    <NetworkTopology
                      accessToken={auth.access_token}
                      onUnauthorized={handleUnauthorized}
                    />
                  </div>
                )}

                {/* HISTORY */}
                {activePage === "History" && (
                  <History
                    accessToken={auth.access_token}
                    onUnauthorized={handleUnauthorized}
                  />
                )}
              </AnimatedContent>
            </motion.div>
          </AnimatePresence>

          {/* FOOTER */}
          <footer className="mt-10 pt-5 border-t border-white/10 flex flex-col sm:flex-row justify-between gap-2 text-xs text-gray-400">
            <p>NerveNet — Autonomous IT Incident Management</p>

            <p>
              Connected to NerveNet FastAPI · Role: {auth.user.role}
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;
