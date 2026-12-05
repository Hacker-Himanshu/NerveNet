import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  apiRequest,
  formatBackendDate,
  normalizeList,
  parseBackendDate,
  type EmergencyRecoveryInfo,
  type UserRole,
} from "../lib/api";

type ApprovalStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Emergency Resolved"
  | "Recovery Failed"
  | "Needs Attention";
type DecisionChoice = "Approve" | "Reject" | "Pause";

type Approval = {
  id: number;
  incident: string;
  title: string;
  device: string;
  severity: string;
  description: string;
  requestedAt: string;
  completedAt: string | null;
  status: ApprovalStatus;
  currentLevel: number;
  assignedRole: string;
  deadlineAt: string | null;
  emergencyRecovery: EmergencyRecoveryInfo | null;
};

type ApprovalHistory = {
  level: number;
  administrator: string | null;
  administrator_role: string | null;
  decision: string;
  comments: string | null;
  timestamp: string;
};

type ApprovalLevel = {
  level_number: number;
  level_name: string;
  assigned_role: string;
  timeout_minutes: number;
  is_active: boolean;
};

type ApprovalApiItem = {
  approval_request_id: number;
  incident_id: string;
  summary: string;
  affected_device: string | null;
  severity: string | null;
  proposed_runbook: string | null;
  current_level: number;
  assigned_role: string;
  approval_status: string;
  deadline: string | null;
  created_at: string;
  completed_at?: string | null;
  emergency_recovery?: EmergencyRecoveryInfo | null;
};

type ApprovalDetail = {
  approval_request_id: number;
  incident_id: string;
  summary: string;
  affected_device: string | null;
  severity: string | null;
  evidence?: unknown;
  proposed_runbook: string | null;
  current_level: number;
  assigned_role: string;
  approval_status: string;
  deadline: string | null;
  created_at: string;
  completed_at?: string | null;
  emergency_recovery?: EmergencyRecoveryInfo | null;
};

type ApprovalsProps = {
  accessToken: string;
  userRole: UserRole;
  selectedApprovalId?: number | null;
  onUnauthorized: () => void;
  onDataChanged?: () => void;
};

function formatCountdown(deadline: string | null, now: number) {
  const parsed = parseBackendDate(deadline);
  if (!parsed) return "Not available";

  const remaining = parsed.getTime() - now;
  if (remaining <= 0) return "Expired";

  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0"
  )}:${String(seconds).padStart(2, "0")}`;
}

function mapApprovalStatus(status: string): ApprovalStatus {
  const normalized = status.toUpperCase();
  if (normalized === "APPROVED") return "Approved";
  if (normalized === "REJECTED") return "Rejected";
  if (normalized === "EMERGENCY_RESOLVED") return "Emergency Resolved";
  if (normalized === "RECOVERY_FAILED") return "Recovery Failed";
  if (normalized === "NEEDS_ATTENTION") return "Needs Attention";
  return "Pending";
}

function getStatusStyle(status: ApprovalStatus) {
  switch (status) {
    case "Approved":
    case "Emergency Resolved":
      return "bg-emerald-950/40 text-emerald-300 border-emerald-500/30";
    case "Rejected":
      return "bg-[#713A30]/35 text-[#E0B2A7] border-[#8B493B]/40";
    case "Recovery Failed":
    case "Needs Attention":
      return "bg-red-950/40 text-red-300 border-red-500/40";
    default:
      return "bg-[#202224]/70 text-[#C28A7C] border-[#8B493B]/30";
  }
}

function getSeverityStyle(severity: string) {
  const value = severity.toLowerCase();
  if (value.includes("critical") || value.includes("high")) {
    return "bg-red-950/40 text-red-300 border-red-500/30";
  }
  if (value.includes("medium") || value.includes("warning")) {
    return "bg-[#713A30]/25 text-[#E0B2A7] border-[#8B493B]/40";
  }
  return "bg-[#202224] text-gray-300 border-white/10";
}

function formatEvidence(evidence: unknown): string {
  if (evidence === null || evidence === undefined || evidence === "") {
    return "No diagnostic evidence recorded.";
  }
  if (typeof evidence === "string") return evidence;
  try {
    return JSON.stringify(evidence, null, 2);
  } catch {
    return String(evidence);
  }
}

function Approvals({
  accessToken,
  userRole,
  selectedApprovalId,
  onUnauthorized,
  onDataChanged,
}: ApprovalsProps) {
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [hierarchy, setHierarchy] = useState<ApprovalLevel[]>([]);
  const [history, setHistory] = useState<Record<number, ApprovalHistory[]>>({});
  const [details, setDetails] = useState<Record<number, ApprovalDetail>>({});
  const [detailErrors, setDetailErrors] = useState<Record<number, string>>({});

  const [expandedApprovalId, setExpandedApprovalId] = useState<number | null>(
    selectedApprovalId ?? null
  );

  const [activeFilter, setActiveFilter] = useState<
    "All" | ApprovalStatus
  >("All");
  const [confirmation, setConfirmation] = useState<{
    approval: Approval;
    decision: DecisionChoice;
  } | null>(null);

  const [reasonInput, setReasonInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [attentionPopup, setAttentionPopup] = useState<Approval | null>(null);
  const [now, setNow] = useState(Date.now());
  const lastAppliedSelectedIdRef = useRef<number | null>(null);
  const autoExpandedOnceRef = useRef(false);
  const expandedIdRef = useRef<number | null>(expandedApprovalId);
  expandedIdRef.current = expandedApprovalId;

  // Super Admin deadline configuration panel
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [timeoutDrafts, setTimeoutDrafts] = useState<Record<number, number>>(
    {}
  );
  const [savingLevel, setSavingLevel] = useState<number | null>(null);
  const [configMessage, setConfigMessage] = useState("");
  const [configError, setConfigError] = useState("");

  const loadApprovalInformation = useCallback(
    async (approvalId: number) => {
      try {
        const [detailData, historyData] = await Promise.all([
          apiRequest<ApprovalDetail>(
            `/approvals/requests/${approvalId}`,
            accessToken,
            {},
            onUnauthorized
          ),
          apiRequest<unknown>(
            `/approvals/requests/${approvalId}/history`,
            accessToken,
            {},
            onUnauthorized
          ),
        ]);

        setDetails((current) => ({
          ...current,
          [approvalId]: detailData,
        }));

        setHistory((current) => ({
          ...current,
          [approvalId]: normalizeList<ApprovalHistory>(historyData),
        }));

        setDetailErrors((current) => {
          const next = { ...current };
          delete next[approvalId];
          return next;
        });
      } catch (error) {
        setDetailErrors((current) => ({
          ...current,
          [approvalId]:
            error instanceof Error
              ? error.message
              : "Unable to load approval details.",
        }));
      }
    },
    [accessToken, onUnauthorized]
  );

  const fetchApprovalsSnapshot = useCallback(async () => {
    const [pendingData, requestsData, hierarchyData] = await Promise.all([
      apiRequest<unknown>(
        "/approvals/pending",
        accessToken,
        {},
        onUnauthorized
      ),
      apiRequest<unknown>(
        "/approvals/requests",
        accessToken,
        {},
        onUnauthorized
      ),
      apiRequest<unknown>(
        "/approvals/hierarchy",
        accessToken,
        {},
        onUnauthorized
      ),
    ]);

    const pendingItems = normalizeList<ApprovalApiItem>(pendingData);
    const allItems = normalizeList<ApprovalApiItem>(requestsData);
    const hierarchyItems = normalizeList<ApprovalLevel>(hierarchyData);

    const mergedMap = new Map<number, ApprovalApiItem>();
    for (const item of [...allItems, ...pendingItems]) {
      const id = Number(item.approval_request_id);
      if (!mergedMap.has(id)) {
        mergedMap.set(id, item);
      }
    }

    const mappedApprovals: Approval[] = Array.from(mergedMap.values())
      .map((item) => ({
        id: Number(item.approval_request_id),
        incident: item.incident_id,
        title: item.summary,
        device: item.affected_device ?? "Not specified",
        severity: item.severity ?? "unknown",
        description: item.proposed_runbook ?? "No proposed runbook specified.",
        requestedAt: item.created_at,
        completedAt: item.completed_at ?? null,
        status: mapApprovalStatus(item.approval_status),
        currentLevel: item.current_level,
        assignedRole: item.assigned_role,
        deadlineAt: item.deadline,
        emergencyRecovery: item.emergency_recovery ?? null,
      }))
      .sort((a, b) => {
        const aPending = a.status === "Pending" ? 0 : 1;
        const bPending = b.status === "Pending" ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        const aTime = parseBackendDate(a.requestedAt)?.getTime() ?? 0;
        const bTime = parseBackendDate(b.requestedAt)?.getTime() ?? 0;
        return bTime - aTime;
      });

    return {
      pendingCount: pendingItems.length,
      mappedApprovals,
      hierarchyItems,
    };
  }, [accessToken, onUnauthorized]);

  const applyApprovalsSnapshot = useCallback(
    (snapshot: {
      pendingCount: number;
      mappedApprovals: Approval[];
      hierarchyItems: ApprovalLevel[];
    }) => {
      setApprovals((previous) => {
        if (previous.length > 0) {
          const newlyEscalatedTerminal = snapshot.mappedApprovals.find(
            (item) => {
              if (
                item.status !== "Needs Attention" &&
                item.status !== "Emergency Resolved" &&
                item.status !== "Recovery Failed"
              ) {
                return false;
              }
              const prev = previous.find((p) => p.id === item.id);
              return prev && prev.status === "Pending";
            }
          );
          if (newlyEscalatedTerminal) {
            setAttentionPopup(newlyEscalatedTerminal);
          }
        }
        return snapshot.mappedApprovals;
      });
      setPendingQueueCount(snapshot.pendingCount);
      setHierarchy(snapshot.hierarchyItems);

      if (!selectedApprovalId && !autoExpandedOnceRef.current) {
        const firstActionable =
          snapshot.mappedApprovals.find(
            (item) =>
              item.status === "Pending" &&
              (item.assignedRole === userRole || userRole === "SUPER_ADMIN")
          ) ??
          snapshot.mappedApprovals.find((item) => item.status === "Pending");
        if (firstActionable) {
          autoExpandedOnceRef.current = true;
          setExpandedApprovalId(firstActionable.id);
          void loadApprovalInformation(firstActionable.id);
        }
      }
    },
    [selectedApprovalId, userRole, loadApprovalInformation]
  );

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    setPageError("");

    try {
      const snapshot = await fetchApprovalsSnapshot();
      applyApprovalsSnapshot(snapshot);
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "Unable to load approval requests."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchApprovalsSnapshot, applyApprovalsSnapshot]);

  useEffect(() => {
    let active = true;
    const sync = () => {
      fetchApprovalsSnapshot()
        .then((snapshot) => {
          if (!active) return;
          applyApprovalsSnapshot(snapshot);
          setPageError("");
          setLoading(false);
        })
        .catch((error) => {
          if (!active) return;
          setPageError(
            error instanceof Error
              ? error.message
              : "Unable to load approval requests."
          );
          setLoading(false);
        });
    };

    sync();
    const interval = window.setInterval(() => {
      sync();
      if (expandedIdRef.current !== null) {
        void loadApprovalInformation(expandedIdRef.current);
      }
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [fetchApprovalsSnapshot, applyApprovalsSnapshot, loadApprovalInformation]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedApprovalId) {
      lastAppliedSelectedIdRef.current = null;
      return;
    }
    if (lastAppliedSelectedIdRef.current === selectedApprovalId) {
      return;
    }
    lastAppliedSelectedIdRef.current = selectedApprovalId;

    setExpandedApprovalId(selectedApprovalId);
    void loadApprovalInformation(selectedApprovalId);

    const timer = window.setTimeout(() => {
      document
        .getElementById(`approval-${selectedApprovalId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 250);

    return () => window.clearTimeout(timer);
  }, [selectedApprovalId, loadApprovalInformation]);

  const toggleApproval = (approval: Approval) => {
    const isOpen = expandedApprovalId === approval.id;
    setExpandedApprovalId(isOpen ? null : approval.id);
    setActionError("");

    if (!isOpen) {
      void loadApprovalInformation(approval.id);
    }
  };

  const filteredApprovals = useMemo(() => {
    if (activeFilter === "All") return approvals;
    return approvals.filter((approval) => approval.status === activeFilter);
  }, [approvals, activeFilter]);

  const approvedCount = useMemo(
    () =>
      approvals.filter(
        (item) =>
          item.status === "Approved" || item.status === "Emergency Resolved"
      ).length,
    [approvals]
  );

  const rejectedCount = useMemo(
    () => approvals.filter((item) => item.status === "Rejected").length,
    [approvals]
  );

  const needsAttentionCount = useMemo(
    () =>
      approvals.filter(
        (item) =>
          item.status === "Needs Attention" ||
          item.status === "Recovery Failed"
      ).length,
    [approvals]
  );

  const handleSaveLevelTimeout = async (levelNumber: number) => {
    const minutes = timeoutDrafts[levelNumber];
    if (!minutes || minutes < 1 || minutes > 1440) {
      setConfigError("Timeout must be between 1 and 1440 minutes.");
      return;
    }
    setSavingLevel(levelNumber);
    setConfigError("");
    setConfigMessage("");
    try {
      await apiRequest(
        `/approvals/config/levels/${levelNumber}`,
        accessToken,
        {
          method: "PUT",
          body: JSON.stringify({ approval_timeout_minutes: minutes }),
        },
        onUnauthorized
      );
      setConfigMessage(
        `Level ${levelNumber} deadline timeout updated to ${minutes} minute(s).`
      );
      await loadApprovals();
    } catch (error) {
      setConfigError(
        error instanceof Error
          ? error.message
          : "Unable to update level timeout."
      );
    } finally {
      setSavingLevel(null);
    }
  };

  const openConfirmation = (approval: Approval, decision: DecisionChoice) => {
    setConfirmation({ approval, decision });
    setReasonInput("");
    setActionError("");
    setSuccessMessage("");
  };

  const closeConfirmation = () => {
    if (actionLoading) return;
    setConfirmation(null);
    setReasonInput("");
    setActionError("");
  };

  const confirmDecision = async () => {
    if (!confirmation || actionLoading) return;

    if (confirmation.decision === "Reject" && !reasonInput.trim()) {
      setActionError("Please provide a reason for rejecting this request.");
      return;
    }

    setActionLoading(true);
    setActionError("");

    try {
      const result = await apiRequest<{
        message: string;
        decision: string;
        status: string;
      }>(
        `/incidents/${encodeURIComponent(
          confirmation.approval.incident
        )}/decision`,
        accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            decision: confirmation.decision,
            reason: reasonInput.trim() ? reasonInput.trim() : null,
          }),
        },
        onUnauthorized
      );

      const processedApprovalId = confirmation.approval.id;
      setSuccessMessage(
        `${confirmation.approval.incident}: ${result.message} (Incident status: ${result.status})`
      );
      setConfirmation(null);
      setReasonInput("");

      await loadApprovals();
      if (expandedApprovalId === processedApprovalId) {
        await loadApprovalInformation(processedApprovalId);
      }
      onDataChanged?.();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to submit the approval decision."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const approvalStats = [
    {
      title: "Pending Approvals",
      value: pendingQueueCount,
      icon: "◷",
    },
    {
      title: "Approved Requests",
      value: approvedCount,
      icon: "✓",
    },
    {
      title: "Rejected Requests",
      value: rejectedCount,
      icon: "✕",
    },
    {
      title: "Needs Attention",
      value: needsAttentionCount,
      icon: "!",
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* PAGE HEADER */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#C28A7C] font-semibold mb-2">
            Operations / Security
          </p>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F1ED]">
            Approval Center
          </h1>

          <p className="text-sm text-gray-400 mt-2">
            Review and authorize sensitive automated operations for role{" "}
            <span className="text-[#E0B2A7] font-semibold">{userRole}</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadApprovals()}
          disabled={loading}
          className="rounded-xl px-4 py-3 text-sm font-semibold bg-[#713A30]/50 border border-[#8B493B]/50 text-white hover:bg-[#713A30] disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "↻ Refresh Requests"}
        </button>
      </section>

      {/* SUCCESS MESSAGE */}
      {successMessage && (
        <section
          className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 flex items-center justify-between gap-3"
          role="status"
        >
          <p className="text-sm text-emerald-200">{successMessage}</p>
          <button
            type="button"
            onClick={() => setSuccessMessage("")}
            className="text-xs text-emerald-300 hover:text-white"
          >
            Dismiss
          </button>
        </section>
      )}

      {/* ERROR */}
      {pageError && (
        <section
          className="rounded-xl border border-red-500/30 bg-red-950/30 p-4"
          role="alert"
        >
          <p className="text-sm font-semibold text-red-300">
            Unable to load approvals
          </p>
          <p className="text-sm text-red-200 mt-1">{pageError}</p>
          <button
            type="button"
            onClick={() => void loadApprovals()}
            className="text-sm underline mt-3 text-red-200"
          >
            Try again
          </button>
        </section>
      )}

      {/* SUMMARY CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {approvalStats.map((stat, index) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.06 }}
            className="glass-card rounded-2xl p-5 text-[#F3F1ED]"
          >
            <div className="flex justify-between items-center">
              <p className="text-sm font-medium text-gray-400">{stat.title}</p>
              <span className="w-10 h-10 rounded-xl bg-[#713A30]/25 border border-[#8B493B]/30 flex items-center justify-center text-lg text-[#C28A7C]">
                {stat.icon}
              </span>
            </div>

            <h2 className="text-3xl font-bold mt-4">
              {loading ? "—" : stat.value.toString().padStart(2, "0")}
            </h2>
          </motion.div>
        ))}
      </section>

      {/* SAFETY BANNER */}
      <section className="bg-[#713A30]/15 backdrop-blur-xl border border-[#8B493B]/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex gap-3">
          <span className="text-xl text-[#C28A7C]">🛡️</span>
          <div>
            <h3 className="font-semibold text-[#F3F1ED]">
              Human-in-the-loop protection
            </h3>
            <p className="text-sm text-gray-300 mt-1">
              The administrator assigned to the active escalation level (or System Manager{" "}
              <span className="text-white font-medium">SUPER_ADMIN</span>) can Accept or Reject. If all 4 levels time out without a response,{" "}
              <span className="text-[#E0B2A7] font-medium">Autonomous Emergency Recovery</span> activates automatically.
            </p>
          </div>
        </div>

        {userRole === "SUPER_ADMIN" && (
          <button
            type="button"
            onClick={() => {
              setShowConfigPanel((prev) => !prev);
              setConfigMessage("");
              setConfigError("");
              setTimeoutDrafts(
                Object.fromEntries(
                  hierarchy.map((l) => [l.level_number, l.timeout_minutes])
                )
              );
            }}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-white/[0.07] border border-white/10 text-xs font-semibold text-white hover:bg-white/[0.14] transition"
          >
            {showConfigPanel
              ? "Hide Level Deadlines"
              : "Configure Level Deadlines"}
          </button>
        )}
      </section>

      {/* SUPER ADMIN LEVEL DEADLINE CONFIG */}
      {userRole === "SUPER_ADMIN" && showConfigPanel && (
        <section className="glass-card rounded-2xl p-5 border border-[#8B493B]/40 space-y-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#C28A7C] font-semibold">
              Super Admin Configuration
            </p>
            <h3 className="text-lg font-bold text-white mt-1">
              Approval Hierarchy Time Deadlines
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              Adjust how long each level has to Accept or Reject before automatic
              escalation (applies to new requests and future escalations).
            </p>
          </div>

          {configError && (
            <p className="text-xs text-red-300 bg-red-950/30 border border-red-500/30 rounded-lg p-2.5">
              {configError}
            </p>
          )}
          {configMessage && (
            <p className="text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded-lg p-2.5">
              {configMessage}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {hierarchy
              .slice()
              .sort((a, b) => a.level_number - b.level_number)
              .map((lvl) => (
                <div
                  key={lvl.level_number}
                  className="rounded-xl bg-[#202224]/70 border border-white/10 p-3.5 space-y-2"
                >
                  <p className="text-xs font-bold text-[#E0B2A7]">
                    Level {lvl.level_number} · {lvl.level_name}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {lvl.assigned_role}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      aria-label={`Level ${lvl.level_number} timeout minutes`}
                      value={
                        timeoutDrafts[lvl.level_number] ?? lvl.timeout_minutes
                      }
                      onChange={(e) =>
                        setTimeoutDrafts((prev) => ({
                          ...prev,
                          [lvl.level_number]: Number(e.target.value),
                        }))
                      }
                      className="glass-input w-20 px-2.5 py-1.5 rounded-lg text-sm"
                    />
                    <span className="text-xs text-gray-400">min</span>
                    <button
                      type="button"
                      disabled={savingLevel === lvl.level_number}
                      onClick={() =>
                        void handleSaveLevelTimeout(lvl.level_number)
                      }
                      className="ml-auto px-3 py-1.5 rounded-lg bg-[#713A30] hover:bg-[#8B493B] text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {savingLevel === lvl.level_number ? "Saving..." : "Save"}
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* APPROVAL REQUESTS */}
      <section className="glass-card text-[#F3F1ED] rounded-2xl p-4 sm:p-6">
        <div className="mb-6">
          <h2 className="text-lg font-bold">Approval Queue & Records</h2>
          <p className="text-sm text-gray-400 mt-1">
            Viewing all active and completed requests across the 4-level approval hierarchy (active Pending requests appear first).
          </p>
        </div>

        {/* FILTERS */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-5">
          {(
            [
              "All",
              "Pending",
              "Approved",
              "Emergency Resolved",
              "Recovery Failed",
              "Rejected",
              "Needs Attention",
            ] as const
          ).map((filter) => (
            <button
              type="button"
              key={filter}
              onClick={() => setActiveFilter(filter)}
              aria-pressed={activeFilter === filter}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition ${
                activeFilter === filter
                  ? "bg-[#713A30]/80 border-[#8B493B] text-white"
                  : "bg-[#202224]/50 border-white/[0.08] text-gray-400 hover:bg-[#36393A]"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        {/* LOADING */}
        {loading && (
          <div className="text-center py-12 text-gray-400">
            <div className="animate-spin w-8 h-8 rounded-full border-2 border-[#C28A7C] border-t-transparent mx-auto mb-4" />
            Loading approval requests...
          </div>
        )}

        {/* APPROVAL CARDS */}
        {!loading && (
          <div className="space-y-4">
            <AnimatePresence mode="popLayout">
              {filteredApprovals.length > 0 ? (
                filteredApprovals.map((approval, index) => {
                  const isExpanded = expandedApprovalId === approval.id;
                  const deadlineDate = parseBackendDate(approval.deadlineAt);
                  const remaining = deadlineDate
                    ? deadlineDate.getTime() - now
                    : null;
                  const isExpired = remaining !== null && remaining <= 0;
                  const canDecideForRole =
                    approval.assignedRole === userRole ||
                    userRole === "SUPER_ADMIN";

                  const approvalDetail = details[approval.id];
                  const approvalHistory = history[approval.id] ?? [];
                  const detailError = detailErrors[approval.id];

                  return (
                    <motion.article
                      id={`approval-${approval.id}`}
                      key={approval.id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2, delay: index * 0.04 }}
                      className={`bg-[#202224]/45 backdrop-blur-xl border rounded-xl p-4 sm:p-5 transition-all ${
                        selectedApprovalId === approval.id
                          ? "border-[#C28A7C]/70 shadow-lg shadow-[#713A30]/10"
                          : "border-white/[0.09] hover:bg-[#36393A]/60"
                      }`}
                    >
                      {/* CARD HEADER */}
                      <button
                        type="button"
                        onClick={() => toggleApproval(approval)}
                        className="w-full text-left"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs text-gray-500">
                              REQ-{approval.id} · {approval.incident} · Level{" "}
                              {approval.currentLevel} ({approval.assignedRole})
                            </p>

                            <h3 className="text-lg font-bold mt-2 text-[#F3F1ED]">
                              {approval.title}
                            </h3>

                            <p className="text-sm text-gray-400 mt-2">
                              Device: {approval.device}
                              {approval.status === "Pending" &&
                                canDecideForRole && (
                                  <span className="ml-2 inline-block px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold">
                                    Action Required (Accept / Reject)
                                  </span>
                                )}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <span
                              className={`px-3 py-1 rounded-full border text-xs font-semibold ${getSeverityStyle(
                                approval.severity
                              )}`}
                            >
                              {approval.severity || "Unspecified"} Severity
                            </span>

                            <span
                              className={`px-3 py-1 rounded-full border text-xs font-semibold ${getStatusStyle(
                                approval.status
                              )}`}
                            >
                              {approval.status}
                            </span>

                            <span className="px-3 py-1 rounded-full border border-white/10 text-xs text-gray-300">
                              {isExpanded ? "Hide ▲" : "View ▼"}
                            </span>
                          </div>
                        </div>
                      </button>

                      {approval.status === "Pending" && (
                        <div className="mt-3 pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-xs text-gray-300">
                            <span className="text-gray-400">Level {approval.currentLevel} Time Remaining: </span>
                            <span
                              className={`font-bold ${
                                isExpired ? "text-red-400" : "text-[#E0B2A7]"
                              }`}
                            >
                              {formatCountdown(approval.deadlineAt, now)}
                            </span>
                          </div>

                          {canDecideForRole && !isExpired ? (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => openConfirmation(approval, "Approve")}
                                className="px-4 py-2 rounded-lg bg-emerald-700/85 border border-emerald-500/50 text-white text-xs font-semibold hover:bg-emerald-600 transition"
                              >
                                ✓ Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => openConfirmation(approval, "Reject")}
                                className="px-4 py-2 rounded-lg bg-[#713A30] border border-[#8B493B] text-white text-xs font-semibold hover:bg-[#8B493B] transition"
                              >
                                ✕ Reject
                              </button>
                            </div>
                          ) : isExpired ? (
                            <span className="text-xs text-red-300">
                              Deadline expired — escalating to next level / Autonomous Emergency Recovery...
                            </span>
                          ) : (
                            <span className="text-xs text-amber-300">
                              Waiting on {approval.assignedRole} (escalates after deadline)
                            </span>
                          )}
                        </div>
                      )}

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.25 }}
                            className="overflow-hidden"
                          >
                            {detailError && (
                              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-200">
                                {detailError}
                              </div>
                            )}

                            {/* PROPOSED RUNBOOK */}
                            <div className="mt-4 rounded-xl bg-[#292B2D]/70 border border-white/[0.08] p-4">
                              <p className="text-xs text-gray-500 mb-2">
                                PROPOSED RUNBOOK / ACTION
                              </p>
                              <p className="text-sm text-gray-200 whitespace-pre-wrap">
                                {approvalDetail?.proposed_runbook ??
                                  approval.description}
                              </p>
                            </div>

                            {/* EVIDENCE */}
                            <div className="mt-4 rounded-xl bg-[#292B2D]/70 border border-white/[0.08] p-4">
                              <p className="text-xs text-gray-500 mb-2">
                                DIAGNOSTIC EVIDENCE
                              </p>
                              <p className="text-sm text-gray-300 whitespace-pre-wrap">
                                {formatEvidence(approvalDetail?.evidence)}
                              </p>
                            </div>

                            {/* CURRENT LEVEL */}
                            <div className="mt-5 rounded-xl bg-[#292B2D]/70 border border-white/[0.08] p-4">
                              <p className="text-xs text-gray-500">
                                CURRENT APPROVAL LEVEL
                              </p>

                              <h4 className="font-semibold text-[#E0B2A7] mt-1">
                                Level {approval.currentLevel}
                              </h4>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                                <div>
                                  <p className="text-xs text-gray-500">
                                    ASSIGNED AUTHORITY
                                  </p>
                                  <p className="text-sm font-semibold mt-1">
                                    {approval.assignedRole}
                                  </p>
                                </div>

                                <div>
                                  <p className="text-xs text-gray-500">
                                    APPROVAL DEADLINE
                                  </p>
                                  <p className="text-sm font-semibold mt-1">
                                    {formatBackendDate(approval.deadlineAt)}
                                  </p>
                                </div>

                                <div>
                                  <p className="text-xs text-gray-500">
                                    REQUESTED
                                  </p>
                                  <p className="text-sm mt-1">
                                    {formatBackendDate(approval.requestedAt)}
                                  </p>
                                </div>

                                <div>
                                  <p className="text-xs text-gray-500">
                                    {approval.status === "Pending"
                                      ? "TIME REMAINING"
                                      : "COMPLETED AT"}
                                  </p>
                                  {approval.status === "Pending" ? (
                                    <p
                                      className={`text-lg font-bold mt-1 ${
                                        isExpired
                                          ? "text-red-400"
                                          : "text-[#E0B2A7]"
                                      }`}
                                    >
                                      {formatCountdown(
                                        approval.deadlineAt,
                                        now
                                      )}
                                    </p>
                                  ) : (
                                    <p className="text-sm mt-1">
                                      {formatBackendDate(approval.completedAt)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* APPROVAL HIERARCHY */}
                            <div className="mt-5 rounded-xl bg-[#292B2D]/60 border border-white/[0.08] p-4 sm:p-5">
                              <p className="text-xs uppercase tracking-[0.16em] text-[#C28A7C] font-semibold">
                                Incident Approval Workflow
                              </p>

                              <h4 className="text-sm font-semibold text-[#F3F1ED] mt-1 mb-4">
                                Approval hierarchy for {approval.incident}
                              </h4>

                              {hierarchy.length > 0 ? (
                                <div className="space-y-2">
                                  {(() => {
                                    const sortedLevels = hierarchy
                                      .slice()
                                      .sort(
                                        (a, b) =>
                                          a.level_number - b.level_number
                                      );
                                    const activeDeadlineMs =
                                      parseBackendDate(
                                        approval.deadlineAt
                                      )?.getTime() ?? null;

                                    return sortedLevels.map(
                                      (level, levelIndex) => {
                                        const isCurrent =
                                          level.level_number ===
                                          approval.currentLevel;

                                        const isPast =
                                          level.level_number <
                                          approval.currentLevel;

                                        const timeoutEntry =
                                          approvalHistory.find(
                                            (h) =>
                                              h.level === level.level_number &&
                                              (h.decision === "TIMEOUT" ||
                                                h.decision === "FINAL_TIMEOUT")
                                          );

                                        let levelDeadlineLabel = `Timeout window: ${level.timeout_minutes} min`;
                                        if (isPast) {
                                          levelDeadlineLabel = timeoutEntry
                                            ? `${level.timeout_minutes}m limit · Timed out ${formatBackendDate(
                                                timeoutEntry.timestamp
                                              )}`
                                            : `${level.timeout_minutes}m limit · Escalated after timeout`;
                                        } else if (isCurrent) {
                                          levelDeadlineLabel =
                                            approval.status === "Pending"
                                              ? `${level.timeout_minutes}m limit · Deadline: ${formatBackendDate(
                                                  approval.deadlineAt
                                                )}`
                                              : `${level.timeout_minutes}m limit · Closed ${formatBackendDate(
                                                  approval.completedAt
                                                )}`;
                                        } else if (
                                          approval.status === "Pending" &&
                                          activeDeadlineMs !== null
                                        ) {
                                          const extraMinutes = sortedLevels
                                            .filter(
                                              (l) =>
                                                l.level_number >
                                                  approval.currentLevel &&
                                                l.level_number <=
                                                  level.level_number &&
                                                l.is_active
                                            )
                                            .reduce(
                                              (sum, l) =>
                                                sum + l.timeout_minutes,
                                              0
                                            );
                                          const projectedDate = new Date(
                                            activeDeadlineMs +
                                              extraMinutes * 60000
                                          );
                                          levelDeadlineLabel = `${level.timeout_minutes}m limit · Est. deadline if escalated: ${projectedDate.toLocaleString(
                                            [],
                                            {
                                              dateStyle: "medium",
                                              timeStyle: "short",
                                            }
                                          )}`;
                                        }

                                        return (
                                          <div key={level.level_number}>
                                            <div
                                              className={`flex items-center gap-3 rounded-xl border p-3 ${
                                                isCurrent
                                                  ? "bg-[#713A30]/20 border-[#C28A7C]/70"
                                                  : isPast
                                                  ? "bg-[#36393A]/55 border-[#858987]/30"
                                                  : "bg-[#202224]/45 border-white/[0.07]"
                                              }`}
                                            >
                                              <div
                                                className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-sm font-bold border ${
                                                  isCurrent
                                                    ? "bg-[#713A30]/50 border-[#C28A7C]/60 text-[#F3D2C9]"
                                                    : isPast
                                                    ? "bg-[#36393A] border-[#858987]/40 text-gray-200"
                                                    : "bg-[#202224] border-white/10 text-gray-500"
                                                }`}
                                              >
                                                {isPast
                                                  ? "✓"
                                                  : level.level_number}
                                              </div>

                                              <div className="flex-1 min-w-0">
                                                <p className="text-[10px] uppercase tracking-wider text-gray-500">
                                                  Level {level.level_number} ·{" "}
                                                  {level.assigned_role}
                                                  {!level.is_active
                                                    ? " (Inactive)"
                                                    : ""}
                                                </p>
                                                <p className="text-sm font-semibold mt-0.5 text-gray-200">
                                                  {level.level_name}
                                                </p>
                                                <p className="text-xs text-[#E0B2A7]/90 mt-1">
                                                  {levelDeadlineLabel}
                                                </p>
                                              </div>

                                              <span
                                                className={`shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full border ${
                                                  isCurrent
                                                    ? "bg-[#713A30]/35 border-[#8B493B]/50 text-[#E0B2A7]"
                                                    : isPast
                                                    ? "bg-emerald-950/40 border-emerald-500/30 text-emerald-300"
                                                    : "bg-[#202224] border-white/[0.08] text-gray-500"
                                                }`}
                                              >
                                                {isCurrent
                                                  ? approval.status ===
                                                    "Pending"
                                                    ? "ACTIVE"
                                                    : approval.status.toUpperCase()
                                                  : isPast
                                                  ? "TIMED OUT"
                                                  : "NEXT"}
                                              </span>
                                            </div>

                                            {levelIndex !==
                                              sortedLevels.length - 1 && (
                                              <div className="pl-4 py-1 text-sm text-gray-600">
                                                ↓
                                              </div>
                                            )}
                                          </div>
                                        );
                                      }
                                    );
                                  })()}
                                </div>
                              ) : (
                                <p className="text-sm text-gray-400">
                                  Approval hierarchy information is unavailable.
                                </p>
                              )}
                            </div>

                            {/* AUTONOMOUS EMERGENCY RECOVERY PANEL */}
                            {(approvalDetail?.emergency_recovery ||
                              approval.emergencyRecovery) &&
                              (() => {
                                const emr =
                                  approvalDetail?.emergency_recovery ??
                                  approval.emergencyRecovery!;
                                const isSuccess =
                                  emr.recovery_status === "RESOLVED";
                                return (
                                  <div
                                    className={`mt-5 rounded-xl border p-4 space-y-3 ${
                                      isSuccess
                                        ? "bg-emerald-950/25 border-emerald-500/35"
                                        : "bg-red-950/25 border-red-500/35"
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div>
                                        <p className="text-[11px] uppercase tracking-wider font-semibold text-[#E0B2A7]">
                                          All 4 Levels Timed Out · Autonomous
                                          Emergency Recovery
                                        </p>
                                        <h4 className="text-sm font-bold text-white mt-1">
                                          Status: {emr.recovery_status}
                                        </h4>
                                      </div>

                                      <span
                                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                                          isSuccess
                                            ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                                            : "bg-red-500/15 border-red-500/35 text-red-300"
                                        }`}
                                      >
                                        {emr.execution_mode}
                                      </span>
                                    </div>

                                    <p className="text-xs text-gray-200 leading-relaxed">
                                      <strong className="text-white">
                                        AI Analysis:
                                      </strong>{" "}
                                      {emr.ai_analysis}
                                    </p>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                      <div className="rounded-lg bg-black/25 border border-white/10 p-3">
                                        <p className="text-gray-400">
                                          SELECTED KB PROCEDURE
                                        </p>
                                        <p className="text-white font-semibold mt-1">
                                          {emr.kb_procedure_code
                                            ? `${emr.kb_procedure_code} — ${
                                                emr.kb_procedure_name ?? ""
                                              }`
                                            : "None (Blocked — No Safe Pre-Approved Procedure)"}
                                        </p>
                                      </div>

                                      <div className="rounded-lg bg-black/25 border border-white/10 p-3">
                                        <p className="text-gray-400">
                                          VERIFICATION RESULT
                                        </p>
                                        <p className="text-white font-semibold mt-1">
                                          {emr.verification_passed === true
                                            ? "PASSED — Incident Resolved"
                                            : emr.verification_passed === false
                                            ? "FAILED — RECOVERY_FAILED"
                                            : "EXECUTION BLOCKED — NEEDS_ATTENTION"}
                                        </p>
                                      </div>
                                    </div>

                                    {emr.verification_details && (
                                      <p className="text-xs text-gray-300">
                                        {emr.verification_details}
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}

                            {/* APPROVAL HISTORY */}
                            <div className="mt-5">
                              <p className="text-xs text-gray-500 font-semibold tracking-wider">
                                APPROVAL HISTORY
                              </p>

                              {approvalHistory.length > 0 ? (
                                <div className="mt-3 space-y-3">
                                  {approvalHistory.map(
                                    (entry, historyIndex) => (
                                      <div
                                        key={`${approval.id}-${historyIndex}`}
                                        className="flex items-start gap-3 text-sm text-gray-300"
                                      >
                                        <span className="w-7 h-7 shrink-0 rounded-full bg-[#36393A] border border-white/10 flex items-center justify-center text-xs">
                                          {entry.decision === "REJECT" ||
                                          entry.decision.includes("TIMEOUT")
                                            ? "!"
                                            : "✓"}
                                        </span>

                                        <div className="min-w-0">
                                          <p className="font-semibold">
                                            {entry.administrator ||
                                              "NerveNet Escalation System"}
                                          </p>
                                          <p className="text-xs text-gray-400 mt-1">
                                            {entry.administrator_role ||
                                              "SYSTEM"}{" "}
                                            · Level {entry.level}
                                          </p>
                                          <p className="text-xs text-[#E0B2A7] mt-1">
                                            {entry.decision}
                                          </p>
                                          {entry.comments && (
                                            <p className="text-xs text-gray-400 mt-1">
                                              {entry.comments}
                                            </p>
                                          )}
                                          <p className="text-xs text-gray-500 mt-1">
                                            {formatBackendDate(entry.timestamp)}
                                          </p>
                                        </div>
                                      </div>
                                    )
                                  )}
                                </div>
                              ) : (
                                <p className="text-xs text-gray-500 mt-2">
                                  No previous approval history is recorded.
                                </p>
                              )}
                            </div>

                            {/* REQUEST ACTIONS */}
                            <div className="border-t border-white/[0.08] pt-4 mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                              <div>
                                <p className="text-xs text-gray-500">
                                  REQUESTED
                                </p>
                                <p className="text-sm mt-1 text-gray-300">
                                  {formatBackendDate(approval.requestedAt)}
                                </p>
                              </div>

                              {approval.status === "Pending" ? (
                                !canDecideForRole ? (
                                  <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                                    Currently at Level {approval.currentLevel} (
                                    {approval.assignedRole}). Sign in with that
                                    role to Accept/Reject, or wait for escalation
                                    after{" "}
                                    {formatBackendDate(approval.deadlineAt)}.
                                  </p>
                                ) : isExpired ? (
                                  <div className="flex flex-wrap items-center gap-3">
                                    <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
                                      Deadline expired — awaiting backend
                                      escalation check.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => void loadApprovals()}
                                      className="px-3 py-2 rounded-lg bg-white/[0.06] border border-white/10 text-xs text-white hover:bg-white/[0.12] transition"
                                    >
                                      Refresh Status
                                    </button>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full lg:w-auto">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openConfirmation(approval, "Approve")
                                      }
                                      className="px-4 py-2.5 rounded-lg bg-emerald-700/80 border border-emerald-500/50 text-white text-sm font-semibold hover:bg-emerald-600 transition"
                                    >
                                      ✓ Accept
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        openConfirmation(approval, "Pause")
                                      }
                                      className="px-4 py-2.5 rounded-lg bg-amber-950/40 border border-amber-500/30 text-amber-200 text-sm font-semibold hover:bg-amber-900/40 transition"
                                    >
                                      Pause / More Info
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        openConfirmation(approval, "Reject")
                                      }
                                      className="px-4 py-2.5 rounded-lg bg-[#713A30] border border-[#8B493B] text-white text-sm font-semibold hover:bg-[#8B493B] transition"
                                    >
                                      ✕ Reject
                                    </button>
                                  </div>
                                )
                              ) : approval.status === "Needs Attention" ? (
                                <div className="rounded-lg border border-red-500/30 bg-red-950/30 px-3 py-2 text-xs text-red-200 max-w-md space-y-1">
                                  <p>
                                    All 4 approval levels expired with no response, and Autonomous Emergency Recovery found no safe pre-approved KB procedure.
                                  </p>
                                  <p className="font-semibold text-red-300">
                                    Status: Needs Attention — dangerous operations blocked & Emergency Response Team notified.
                                  </p>
                                </div>
                              ) : approval.status === "Emergency Resolved" ? (
                                <p className="text-sm font-semibold text-emerald-300">
                                  Status: Resolved by Autonomous Emergency Recovery (after 4-level timeout)
                                </p>
                              ) : approval.status === "Recovery Failed" ? (
                                <p className="text-sm font-semibold text-red-300">
                                  Status: Recovery Failed — Emergency Response Team notified
                                </p>
                              ) : (
                                <p className="text-sm font-semibold text-gray-400">
                                  Status: {approval.status}
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.article>
                  );
                })
              ) : (
                <div className="text-center py-12">
                  <div className="w-14 h-14 rounded-2xl bg-[#36393A]/60 border border-white/[0.08] flex items-center justify-center mx-auto text-2xl text-[#C28A7C]">
                    ✓
                  </div>

                  <p className="font-semibold mt-4">No approvals found</p>

                  <p className="text-sm text-gray-400 mt-2">
                    There are no approval requests matching "{activeFilter}" for
                    your account.
                  </p>
                </div>
              )}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* 2-LINE FINAL TIMEOUT / ATTENTION NEEDED POPUP */}
      <AnimatePresence>
        {attentionPopup && (
          <motion.div
            className="fixed inset-0 z-[110] bg-[#202224]/85 backdrop-blur-md flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAttentionPopup(null)}
          >
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="approvals-attention-title"
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-md glass-modal border border-red-500/40 rounded-2xl p-6 text-white space-y-4"
            >
              <div>
                <p className="text-xs uppercase tracking-widest text-red-300 font-semibold">
                  {attentionPopup.incident} · Request #{attentionPopup.id}
                </p>
                <h2
                  id="approvals-attention-title"
                  className="text-xl font-bold mt-1"
                >
                  Status: Attention Needed
                </h2>
              </div>

              <div className="space-y-2 text-sm leading-relaxed">
                {attentionPopup.status === "Emergency Resolved" ? (
                  <>
                    <p className="text-gray-100">
                      All 4 approval levels timed out — Autonomous Emergency
                      Recovery executed{" "}
                      {attentionPopup.emergencyRecovery?.kb_procedure_code ??
                        "a safe KB procedure"}
                      .
                    </p>
                    <p className="text-emerald-300">
                      Recovery verification succeeded and the incident is now
                      RESOLVED.
                    </p>
                  </>
                ) : attentionPopup.status === "Recovery Failed" ? (
                  <>
                    <p className="text-gray-100">
                      All 4 approval levels timed out and Autonomous Emergency
                      Recovery attempted{" "}
                      {attentionPopup.emergencyRecovery?.kb_procedure_code ??
                        "a KB procedure"}
                      .
                    </p>
                    <p className="text-red-200">
                      Recovery verification failed (RECOVERY_FAILED) — the
                      emergency response team has been notified.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-gray-100">
                      No one accepted this critical approval request across
                      Levels 1–4 and no safe pre-approved recovery procedure
                      existed.
                    </p>
                    <p className="text-red-200">
                      Dangerous operations were blocked — status is
                      NEEDS_ATTENTION and the emergency response team has been
                      notified.
                    </p>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setAttentionPopup(null)}
                className="w-full rounded-xl bg-[#713A30] hover:bg-[#8B493B] py-3 text-sm font-semibold transition"
              >
                Acknowledge
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* APPROVE / PAUSE / REJECT CONFIRMATION */}
      <AnimatePresence>
        {confirmation && (
          <motion.div
            className="fixed inset-0 z-[100] bg-[#202224]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeConfirmation}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="approval-modal-title"
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto glass-modal rounded-2xl p-5 sm:p-7 text-white"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-gray-400 tracking-wider">
                    FINAL CONFIRMATION
                  </p>

                  <h2
                    id="approval-modal-title"
                    className="text-xl sm:text-2xl font-bold mt-2"
                  >
                    {confirmation.decision === "Approve"
                      ? "Accept & Resolve this incident?"
                      : confirmation.decision === "Reject"
                      ? "Reject this request?"
                      : "Pause this approval request?"}
                  </h2>
                  <p className="text-xs text-gray-400 mt-1">
                    {confirmation.decision === "Approve"
                      ? "Accepting approves the proposed runbook simulation and marks the incident Resolved."
                      : confirmation.decision === "Reject"
                      ? "Rejecting sets the incident status to Rejected and blocks repair execution."
                      : "Pausing keeps the request waiting while additional info is gathered."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeConfirmation}
                  disabled={actionLoading}
                  aria-label="Close confirmation"
                  className="w-9 h-9 shrink-0 rounded-lg bg-white/[0.07] border border-white/[0.08] hover:bg-white/[0.14] transition"
                >
                  ✕
                </button>
              </div>

              <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4 mt-6">
                <p className="text-xs text-gray-400">REQUESTED ACTION</p>

                <h3 className="font-semibold mt-2">
                  {confirmation.approval.title}
                </h3>

                <p className="text-sm text-gray-400 mt-2">
                  {confirmation.approval.device} ·{" "}
                  {confirmation.approval.incident}
                </p>

                <p className="text-sm text-[#E0B2A7] mt-3">
                  Assigned to: {confirmation.approval.assignedRole}
                </p>

                <p className="text-xs text-gray-400 mt-1">
                  Approval Level {confirmation.approval.currentLevel}
                </p>
              </div>

              <div className="mt-5">
                <label
                  htmlFor="decision-reason"
                  className="text-sm font-semibold text-white"
                >
                  {confirmation.decision === "Reject"
                    ? "Rejection reason *"
                    : "Decision notes (optional)"}
                </label>

                <textarea
                  id="decision-reason"
                  value={reasonInput}
                  onChange={(event) => setReasonInput(event.target.value)}
                  placeholder={
                    confirmation.decision === "Reject"
                      ? "Explain why this action is being rejected..."
                      : "Add optional review notes for the audit log..."
                  }
                  rows={4}
                  maxLength={1000}
                  className="w-full mt-2 bg-[#202224]/70 border border-white/[0.12] rounded-xl p-3 text-sm text-white placeholder:text-gray-500 outline-none focus:border-[#C28A7C]"
                />

                <p className="text-xs text-gray-500 mt-1">
                  {reasonInput.length}/1000 characters
                </p>
              </div>

              {actionError && (
                <div className="mt-4 rounded-lg border border-red-500/30 bg-red-950/30 p-3">
                  <p className="text-sm text-red-300">{actionError}</p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                <button
                  type="button"
                  onClick={closeConfirmation}
                  disabled={actionLoading}
                  className="flex-1 rounded-xl bg-[#36393A] border border-white/10 py-3 text-sm font-semibold hover:bg-[#454849] transition disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={
                    actionLoading ||
                    (confirmation.decision === "Reject" && !reasonInput.trim())
                  }
                  onClick={() => void confirmDecision()}
                  className="flex-1 rounded-xl bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-40 disabled:cursor-not-allowed py-3 text-sm font-semibold transition"
                >
                  {actionLoading
                    ? "Submitting..."
                    : confirmation.decision === "Approve"
                    ? "Confirm Accept & Resolve"
                    : `Confirm ${confirmation.decision}`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Approvals;
