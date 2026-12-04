import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type ApprovalStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Needs Attention";

type Approval = {
  id: string;
  incident: string;
  title: string;
  device: string;
  risk: "Low" | "Medium" | "High";
  description: string;
  requestedAt: string;
  status: ApprovalStatus;
  currentLevel: number;
  assignedRole: string;
  deadlineAt: string;
  escalationHistory: string[];
};

type ApprovalsProps = {
  selectedApprovalId?: string | null;
};

// --------------------------------------------------
// APPROVAL HIERARCHY
// --------------------------------------------------

const approvalLevels = [
  {
    level: 1,
    role: "Network Operator",
    description: "Initial approval authority",
  },
  {
    level: 2,
    role: "Senior Network Engineer",
    description: "First escalation authority",
  },
  {
    level: 3,
    role: "Network Administrator",
    description: "Second escalation authority",
  },
  {
    level: 4,
    role: "System Manager",
    description: "Final approval authority",
  },
];

// --------------------------------------------------
// DEMO TIMER
// --------------------------------------------------

const APPROVAL_TIMEOUT_MINUTES = 1;

const getDeadline = (minutes: number) =>
  new Date(Date.now() + minutes * 60 * 1000).toISOString();

// --------------------------------------------------
// INITIAL APPROVAL DATA
// --------------------------------------------------

const initialApprovals: Approval[] = [
  {
    id: "APR-001",
    incident: "INC-1042",
    title: "Run switch uplink health check",
    device: "lab-sw-01",
    risk: "Medium",
    description:
      "Check the switch uplink interface status, connectivity and error counters.",
    requestedAt: "Today",
    status: "Pending",
    currentLevel: 1,
    assignedRole: "Network Operator",
    deadlineAt: getDeadline(APPROVAL_TIMEOUT_MINUTES),
    escalationHistory: [],
  },
  {
    id: "APR-002",
    incident: "INC-1041",
    title: "Restart VPN tunnel service",
    device: "lab-rtr-02",
    risk: "High",
    description:
      "Restart the VPN tunnel service to attempt recovery of the failed connection.",
    requestedAt: "Today",
    status: "Pending",
    currentLevel: 2,
    assignedRole: "Senior Network Engineer",
    deadlineAt: getDeadline(APPROVAL_TIMEOUT_MINUTES),
    escalationHistory: ["Network Operator"],
  },
  {
    id: "APR-003",
    incident: "INC-1038",
    title: "Run endpoint connectivity test",
    device: "lab-host-03",
    risk: "Low",
    description:
      "Perform a predefined connectivity test against the affected endpoint.",
    requestedAt: "Today",
    status: "Pending",
    currentLevel: 3,
    assignedRole: "Network Administrator",
    deadlineAt: getDeadline(APPROVAL_TIMEOUT_MINUTES),
    escalationHistory: [
      "Network Operator",
      "Senior Network Engineer",
    ],
  },
];

// --------------------------------------------------
// COUNTDOWN FORMATTER
// --------------------------------------------------

function formatCountdown(deadline: string, now: number) {
  const remaining = Math.max(
    0,
    new Date(deadline).getTime() - now
  );

  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  return `${String(hours).padStart(2, "0")}:${String(
    minutes
  ).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

function Approvals({ selectedApprovalId }: ApprovalsProps) {
  const [approvals, setApprovals] = useState<Approval[]>(
    initialApprovals
  );

  const [selectedApproval, setSelectedApproval] =
    useState<Approval | null>(null);

  const [confirmation, setConfirmation] =
    useState<"Approved" | "Rejected" | null>(null);

  const [activeFilter, setActiveFilter] = useState("All");

  const [rejectionReason, setRejectionReason] = useState("");

  const [now, setNow] = useState(Date.now());

  const [finalTimeoutNotice, setFinalTimeoutNotice] =
    useState<Approval | null>(null);

  const [expandedApprovalId, setExpandedApprovalId] =
    useState<string | null>(selectedApprovalId ?? null);

  // Prevent duplicate timeout processing.
  const processedTimeouts = useRef<Set<string>>(new Set());

  // ------------------------------------------------
  // COUNTDOWN CLOCK
  // ------------------------------------------------

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // ------------------------------------------------
  // OPEN APPROVAL SELECTED FROM DASHBOARD POPUP
  // ------------------------------------------------

  useEffect(() => {
    if (!selectedApprovalId) return;

    const matchingApproval = approvals.find(
      (approval) => approval.id === selectedApprovalId
    );

    if (matchingApproval) {
      setExpandedApprovalId(selectedApprovalId);

      const element = document.getElementById(
        `approval-${selectedApprovalId}`
      );

      element?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [selectedApprovalId, approvals]);

  // ------------------------------------------------
  // AUTOMATIC ESCALATION ENGINE - FRONTEND DEMO
  // ------------------------------------------------

  useEffect(() => {
    const expiredApprovals = approvals.filter((approval) => {
      if (approval.status !== "Pending") return false;

      const deadline = new Date(
        approval.deadlineAt
      ).getTime();

      const timeoutKey = `${approval.id}-${approval.currentLevel}-${approval.deadlineAt}`;

      return (
        deadline <= now &&
        !processedTimeouts.current.has(timeoutKey)
      );
    });

    if (expiredApprovals.length === 0) return;

    expiredApprovals.forEach((expiredApproval) => {
      const timeoutKey = `${expiredApproval.id}-${expiredApproval.currentLevel}-${expiredApproval.deadlineAt}`;

      processedTimeouts.current.add(timeoutKey);

      // FINAL LEVEL TIMEOUT
      if (expiredApproval.currentLevel === 4) {
        setFinalTimeoutNotice(expiredApproval);
      }
    });

    setApprovals((currentApprovals) =>
      currentApprovals.map((approval) => {
        const expiredApproval = expiredApprovals.find(
          (item) => item.id === approval.id
        );

        if (
          !expiredApproval ||
          approval.status !== "Pending" ||
          approval.currentLevel !== expiredApproval.currentLevel ||
          approval.deadlineAt !== expiredApproval.deadlineAt
        ) {
          return approval;
        }

        const currentAuthority = approvalLevels.find(
          (level) => level.level === approval.currentLevel
        );

        // SYSTEM MANAGER FINAL TIMEOUT
        if (approval.currentLevel === 4) {
          return {
            ...approval,
            status: "Needs Attention",
            escalationHistory: [
              ...approval.escalationHistory,
              "System Manager - Final timeout",
            ],
          };
        }

        // FIND NEXT APPROVAL LEVEL
        const nextLevel = approvalLevels.find(
          (level) => level.level === approval.currentLevel + 1
        );

        if (!nextLevel) return approval;

        // AUTOMATICALLY ESCALATE
        return {
          ...approval,
          currentLevel: nextLevel.level,
          assignedRole: nextLevel.role,
          deadlineAt: getDeadline(APPROVAL_TIMEOUT_MINUTES),
          escalationHistory: [
            ...approval.escalationHistory,
            `${currentAuthority?.role ?? approval.assignedRole} - Timed out`,
          ],
        };
      })
    );
  }, [now, approvals]);

  // ------------------------------------------------
  // FILTER APPROVALS
  // ------------------------------------------------

  const filteredApprovals = useMemo(() => {
    if (activeFilter === "All") return approvals;

    return approvals.filter(
      (approval) => approval.status === activeFilter
    );
  }, [approvals, activeFilter]);

  // ------------------------------------------------
  // SUMMARY STATISTICS
  // ------------------------------------------------

  const pendingCount = approvals.filter(
    (item) => item.status === "Pending"
  ).length;

  const approvedCount = approvals.filter(
    (item) => item.status === "Approved"
  ).length;

  const rejectedCount = approvals.filter(
    (item) => item.status === "Rejected"
  ).length;

  const attentionCount = approvals.filter(
    (item) => item.status === "Needs Attention"
  ).length;

  // ------------------------------------------------
  // RISK STYLES
  // ------------------------------------------------

  const getRiskStyle = (risk: string) => {
    switch (risk) {
      case "High":
        return "bg-[#713A30]/35 text-[#E0B2A7] border-[#8B493B]/50";

      case "Medium":
        return "bg-[#36393A]/70 text-[#F3F1ED] border-[#858987]/30";

      case "Low":
        return "bg-[#202224]/70 text-[#B5B5B0] border-[#858987]/25";

      default:
        return "bg-[#36393A] text-[#F3F1ED] border-white/10";
    }
  };

  // ------------------------------------------------
  // STATUS STYLES
  // ------------------------------------------------

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "Approved":
        return "bg-emerald-950/40 text-emerald-300 border-emerald-500/30";

      case "Rejected":
        return "bg-[#713A30]/35 text-[#E0B2A7] border-[#8B493B]/40";

      case "Needs Attention":
        return "bg-red-950/40 text-red-300 border-red-500/40";

      default:
        return "bg-[#202224]/70 text-[#C28A7C] border-[#8B493B]/30";
    }
  };

  // ------------------------------------------------
  // OPEN CONFIRMATION
  // ------------------------------------------------

  const openConfirmation = (
    approval: Approval,
    decision: "Approved" | "Rejected"
  ) => {
    setSelectedApproval(approval);
    setConfirmation(decision);
    setRejectionReason("");
  };

  // ------------------------------------------------
  // CLOSE MODAL
  // ------------------------------------------------

  const closeModal = () => {
    setSelectedApproval(null);
    setConfirmation(null);
    setRejectionReason("");
  };

  // ------------------------------------------------
  // APPROVE / REJECT DECISION
  // ------------------------------------------------

  const confirmDecision = () => {
    if (!selectedApproval || !confirmation) return;

    if (
      confirmation === "Rejected" &&
      !rejectionReason.trim()
    ) {
      return;
    }

    setApprovals((current) =>
      current.map((approval) => {
        if (approval.id !== selectedApproval.id) {
          return approval;
        }

        if (approval.status !== "Pending") {
          return approval;
        }

        return {
          ...approval,
          status: confirmation,
          escalationHistory: [
            ...approval.escalationHistory,
            confirmation === "Approved"
              ? `${approval.assignedRole} - Approved`
              : `${approval.assignedRole} - Rejected: ${rejectionReason}`,
          ],
        };
      })
    );

    closeModal();
  };

  // ------------------------------------------------
  // DISMISS FINAL TIMEOUT POPUP
  // ------------------------------------------------

  const closeFinalNotice = () => {
    setFinalTimeoutNotice(null);
  };

  // ------------------------------------------------
  // UI
  // ------------------------------------------------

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
            Review and authorize sensitive automated operations.
          </p>
        </div>

        <div className="glass-card rounded-xl px-4 py-3">
          <p className="text-xs text-gray-500 tracking-wider">
            APPROVAL POLICY
          </p>

          <p className="text-sm font-medium mt-1 text-[#F3F1ED]">
            Human authorization required
          </p>
        </div>
      </section>

      {/* SUMMARY CARDS */}

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            title: "Pending Approvals",
            value: pendingCount,
            icon: "◷",
          },
          {
            title: "Approved",
            value: approvedCount,
            icon: "✓",
          },
          {
            title: "Rejected",
            value: rejectedCount,
            icon: "✕",
          },
          {
            title: "Needs Attention",
            value: attentionCount,
            icon: "!",
          },
        ].map((stat, index) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.08 }}
            className="glass-card rounded-2xl p-5 text-[#F3F1ED]"
          >
            <div className="flex justify-between items-center">
              <p className="text-sm font-medium text-gray-400">
                {stat.title}
              </p>

              <span className="w-10 h-10 rounded-xl bg-[#713A30]/25 border border-[#8B493B]/30 flex items-center justify-center text-lg text-[#C28A7C]">
                {stat.icon}
              </span>
            </div>

            <h2 className="text-3xl font-bold mt-4">
              {stat.value.toString().padStart(2, "0")}
            </h2>
          </motion.div>
        ))}
      </section>

      {/* SAFETY BANNER */}

      <section className="bg-[#713A30]/15 backdrop-blur-xl border border-[#8B493B]/35 rounded-xl p-4 flex gap-3">
        <span className="text-xl text-[#C28A7C]">🛡️</span>

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">
            Human-in-the-loop protection
          </h3>

          <p className="text-sm text-gray-300 mt-1">
            Sensitive operations require human authorization.
            If an approval expires, the request automatically
            moves to the next authority.
          </p>
        </div>
      </section>

      {/* APPROVAL REQUESTS */}

      <section className="glass-card text-[#F3F1ED] rounded-2xl p-4 sm:p-6">
        <div className="mb-6">
          <h2 className="text-lg font-bold">
            Requested Actions
          </h2>

          <p className="text-sm text-gray-400 mt-1">
            Review action details, assigned authority and escalation status.
          </p>
        </div>

        {/* FILTERS */}

        <div className="flex gap-2 overflow-x-auto pb-3 mb-5">
          {[
            "All",
            "Pending",
            "Approved",
            "Rejected",
            "Needs Attention",
          ].map((filter) => (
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

        {/* APPROVAL CARDS */}

        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {filteredApprovals.length > 0 ? (
              filteredApprovals.map((approval, index) => {
                const remaining =
                  new Date(approval.deadlineAt).getTime() - now;

                const expired = remaining <= 0;

                const isExpanded =
                  expandedApprovalId === approval.id;

                return (
                  <motion.article
                    id={`approval-${approval.id}`}
                    key={approval.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{
                      duration: 0.2,
                      delay: index * 0.04,
                    }}
                    className={`bg-[#202224]/45 backdrop-blur-xl border rounded-xl p-4 sm:p-5 transition-all ${
                      selectedApprovalId === approval.id
                        ? "border-[#C28A7C]/70 shadow-lg shadow-[#713A30]/10"
                        : "border-white/[0.09] hover:bg-[#36393A]/60"
                    }`}
                  >

                    {/* INCIDENT HEADER */}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedApprovalId(
                          isExpanded ? null : approval.id
                        )
                      }
                      className="w-full text-left"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500">
                            {approval.id} · {approval.incident}
                          </p>

                          <h3 className="text-lg font-bold mt-2 text-[#F3F1ED]">
                            {approval.title}
                          </h3>

                          <p className="text-sm text-gray-400 mt-2">
                            Device: {approval.device}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <span
                            className={`px-3 py-1 rounded-full border text-xs font-semibold ${getRiskStyle(
                              approval.risk
                            )}`}
                          >
                            {approval.risk} Risk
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

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.25 }}
                          className="overflow-hidden"
                        >

                          <p className="text-sm text-gray-300 mt-4">
                            {approval.description}
                          </p>

                          {/* CURRENT APPROVAL LEVEL */}

                          <div className="mt-5 rounded-xl bg-[#292B2D]/70 border border-white/[0.08] p-4">
                            <div className="flex justify-between items-center gap-3">
                              <div>
                                <p className="text-xs text-gray-500">
                                  CURRENT APPROVAL LEVEL
                                </p>

                                <h4 className="font-semibold text-[#E0B2A7] mt-1">
                                  Level {approval.currentLevel} of 4
                                </h4>
                              </div>

                              <span className="text-xs px-3 py-1 rounded-full bg-[#713A30]/30 border border-[#8B493B]/40 text-[#E0B2A7]">
                                {approval.currentLevel === 4
                                  ? "FINAL LEVEL"
                                  : "IN PROGRESS"}
                              </span>
                            </div>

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
                                  {new Date(
                                    approval.deadlineAt
                                  ).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    second: "2-digit",
                                  })}
                                </p>
                              </div>
                            </div>

                            {/* COUNTDOWN */}

                            {approval.status === "Pending" && (
                              <div className="mt-4 pt-4 border-t border-white/[0.08]">
                                <p className="text-xs text-gray-500 mb-2">
                                  TIME REMAINING
                                </p>

                                <div
                                  className={`text-2xl font-bold tracking-wider ${
                                    expired
                                      ? "text-red-400"
                                      : remaining < 300000
                                      ? "text-[#E0B2A7]"
                                      : "text-[#F3F1ED]"
                                  }`}
                                >
                                  {formatCountdown(
                                    approval.deadlineAt,
                                    now
                                  )}
                                </div>

                                <p className="text-xs text-gray-500 mt-2">
                                  If no decision is received,
                                  NerveNet automatically escalates
                                  this request.
                                </p>
                              </div>
                            )}
                          </div>

                          {/* FOUR-LEVEL WORKFLOW */}

                          <div className="mt-5 rounded-xl bg-[#292B2D]/60 border border-white/[0.08] p-4 sm:p-5">
                            <div className="mb-4">
                              <p className="text-xs uppercase tracking-[0.16em] text-[#C28A7C] font-semibold">
                                Incident Approval Workflow
                              </p>

                              <h4 className="text-sm font-semibold text-[#F3F1ED] mt-1">
                                Approval progress for {approval.incident}
                              </h4>
                            </div>

                            <div className="space-y-2">
                              {approvalLevels.map(
                                (level, levelIndex) => {
                                  const isEscalated =
                                    level.level < approval.currentLevel;

                                  const isCurrent =
                                    level.level === approval.currentLevel;

                                  const isWaiting =
                                    level.level > approval.currentLevel;

                                  const isFinalTimeout =
                                    approval.status === "Needs Attention" &&
                                    level.level === 4;

                                  const isApproved =
                                    approval.status === "Approved" &&
                                    level.level === approval.currentLevel;

                                  const isRejected =
                                    approval.status === "Rejected" &&
                                    level.level === approval.currentLevel;

                                  return (
                                    <div
                                      key={`${approval.id}-level-${level.level}`}
                                    >
                                      <div
                                        className={`flex items-center gap-3 rounded-xl border p-3 ${
                                          isCurrent &&
                                          approval.status === "Pending"
                                            ? "bg-[#713A30]/20 border-[#C28A7C]/70"
                                            : isEscalated
                                            ? "bg-[#36393A]/55 border-[#858987]/30"
                                            : "bg-[#202224]/45 border-white/[0.07]"
                                        }`}
                                      >
                                        <div
                                          className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-sm font-bold border ${
                                            isCurrent
                                              ? "bg-[#713A30]/50 border-[#C28A7C]/60 text-[#F3D2C9]"
                                              : isEscalated
                                              ? "bg-[#36393A] border-[#858987]/40 text-gray-200"
                                              : "bg-[#202224] border-white/10 text-gray-500"
                                          }`}
                                        >
                                          {isEscalated
                                            ? "↗"
                                            : isApproved
                                            ? "✓"
                                            : isRejected
                                            ? "×"
                                            : level.level}
                                        </div>

                                        <div className="flex-1 min-w-0">
                                          <p className="text-[10px] uppercase tracking-wider text-gray-500">
                                            Level {level.level}
                                          </p>

                                          <p className="text-sm font-semibold mt-0.5 text-gray-200">
                                            {level.role}
                                          </p>
                                        </div>

                                        <span
                                          className={`shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full border ${
                                            isFinalTimeout
                                              ? "bg-red-950/40 border-red-500/40 text-red-300"
                                              : isApproved
                                              ? "bg-emerald-950/40 border-emerald-500/30 text-emerald-300"
                                              : isRejected
                                              ? "bg-red-950/40 border-red-500/30 text-red-300"
                                              : isCurrent
                                              ? "bg-[#713A30]/35 border-[#8B493B]/50 text-[#E0B2A7]"
                                              : isEscalated
                                              ? "bg-[#36393A] border-white/10 text-gray-300"
                                              : "bg-[#202224] border-white/[0.08] text-gray-500"
                                          }`}
                                        >
                                          {isFinalTimeout
                                            ? "TIMED OUT"
                                            : isApproved
                                            ? "APPROVED"
                                            : isRejected
                                            ? "REJECTED"
                                            : isCurrent
                                            ? "ACTIVE"
                                            : isEscalated
                                            ? "ESCALATED"
                                            : isWaiting
                                            ? "WAITING"
                                            : "WAITING"}
                                        </span>
                                      </div>

                                      {levelIndex !== 3 && (
                                        <div className="pl-4 py-1 text-sm text-gray-600">
                                          ↓
                                        </div>
                                      )}
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          </div>

                          {/* ESCALATION HISTORY */}

                          <div className="mt-5">
                            <p className="text-xs text-gray-500 font-semibold tracking-wider">
                              ESCALATION HISTORY
                            </p>

                            {approval.escalationHistory.length > 0 ? (
                              <div className="mt-3 space-y-2">
                                {approval.escalationHistory.map(
                                  (entry, historyIndex) => (
                                    <div
                                      key={`${approval.id}-${historyIndex}`}
                                      className="flex items-start gap-3 text-sm text-gray-300"
                                    >
                                      <span className="w-6 h-6 shrink-0 rounded-full bg-[#36393A] border border-white/10 flex items-center justify-center text-xs">
                                        ✓
                                      </span>

                                      <span>{entry}</span>
                                    </div>
                                  )
                                )}
                              </div>
                            ) : (
                              <p className="text-xs text-gray-500 mt-2">
                                No previous escalations.
                                This is the initial approval level.
                              </p>
                            )}
                          </div>

                          {/* ACTIONS */}

                          <div className="border-t border-white/[0.08] pt-4 mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                            <div>
                              <p className="text-xs text-gray-500">
                                REQUESTED
                              </p>

                              <p className="text-sm mt-1 text-gray-300">
                                {approval.requestedAt}
                              </p>
                            </div>

                            {approval.status === "Pending" ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full lg:w-auto">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openConfirmation(
                                      approval,
                                      "Approved"
                                    )
                                  }
                                  className="px-4 py-2.5 rounded-lg bg-[#713A30]/85 border border-[#8B493B]/60 text-white text-sm font-semibold hover:bg-[#8B493B] transition"
                                >
                                  Review & Approve
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    openConfirmation(
                                      approval,
                                      "Rejected"
                                    )
                                  }
                                  className="px-4 py-2.5 rounded-lg bg-[#292B2D] border border-white/[0.12] text-white text-sm font-semibold hover:bg-[#36393A] transition"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <p className="text-sm font-semibold text-gray-400">
                                Decision recorded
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

                <p className="font-semibold mt-4">
                  No approvals found
                </p>

                <p className="text-sm text-gray-400 mt-2">
                  Try another filter.
                </p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* APPROVE / REJECT CONFIRMATION MODAL */}

      <AnimatePresence>
        {selectedApproval && confirmation && (
          <motion.div
            className="fixed inset-0 z-[100] bg-[#202224]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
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
                    {confirmation === "Approved"
                      ? "Approve this action?"
                      : "Reject this action?"}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close confirmation"
                  className="w-9 h-9 shrink-0 rounded-lg bg-white/[0.07] border border-white/[0.08] hover:bg-white/[0.14] transition"
                >
                  ✕
                </button>
              </div>

              <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4 mt-6">
                <p className="text-xs text-gray-400">
                  REQUESTED ACTION
                </p>

                <h3 className="font-semibold mt-2">
                  {selectedApproval.title}
                </h3>

                <p className="text-sm text-gray-400 mt-2">
                  {selectedApproval.device} · {selectedApproval.incident}
                </p>

                <p className="text-sm text-[#E0B2A7] mt-3">
                  Assigned to: {selectedApproval.assignedRole}
                </p>

                <p className="text-xs text-gray-400 mt-1">
                  Approval Level {selectedApproval.currentLevel} of 4
                </p>
              </div>

              {/* REJECTION REASON */}

              {confirmation === "Rejected" && (
                <div className="mt-5">
                  <label
                    htmlFor="rejection-reason"
                    className="text-sm font-semibold text-white"
                  >
                    Rejection reason *
                  </label>

                  <textarea
                    id="rejection-reason"
                    value={rejectionReason}
                    onChange={(event) =>
                      setRejectionReason(event.target.value)
                    }
                    placeholder="Explain why this action is being rejected..."
                    rows={4}
                    className="w-full mt-2 bg-[#202224]/70 border border-white/[0.12] rounded-xl p-3 text-sm text-white placeholder:text-gray-500 outline-none focus:border-[#C28A7C]"
                  />

                  {!rejectionReason.trim() && (
                    <p className="text-xs text-red-300 mt-2">
                      A rejection reason is required.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 rounded-xl bg-[#36393A] border border-white/10 py-3 text-sm font-semibold hover:bg-[#454849] transition"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={
                    confirmation === "Rejected" &&
                    !rejectionReason.trim()
                  }
                  onClick={confirmDecision}
                  className="flex-1 rounded-xl bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-40 disabled:cursor-not-allowed py-3 text-sm font-semibold transition"
                >
                  Confirm {confirmation}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FINAL SYSTEM MANAGER TIMEOUT POPUP */}

      <AnimatePresence>
        {finalTimeoutNotice && (
          <motion.div
            className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="final-timeout-title"
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="w-full max-w-lg rounded-2xl bg-[#292B2D] border border-red-500/30 p-6 sm:p-8 text-white shadow-2xl"
            >
              <div className="w-14 h-14 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-2xl mx-auto">
                ⚠️
              </div>

              <h2
                id="final-timeout-title"
                className="text-xl sm:text-2xl font-bold text-center mt-5"
              >
                Approval Escalation Completed
              </h2>

              <p className="text-sm text-gray-400 text-center mt-2">
                Final approval timeout
              </p>

              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mt-6">
                <p className="text-sm font-semibold text-red-300">
                  All approval levels have timed out.
                </p>

                <p className="text-sm text-gray-300 mt-2 leading-6">
                  The Network Operator, Senior Network Engineer,
                  Network Administrator and System Manager did
                  not respond to this approval request.
                </p>
              </div>

              <div className="mt-5 space-y-2 text-sm text-gray-300">
                <p>
                  <strong>Approval ID:</strong>{" "}
                  {finalTimeoutNotice.id}
                </p>

                <p>
                  <strong>Incident:</strong>{" "}
                  {finalTimeoutNotice.incident}
                </p>

                <p>
                  <strong>Final authority:</strong>{" "}
                  System Manager
                </p>

                <p>
                  <strong>Status:</strong>{" "}
                  <span className="text-red-300">
                    NEEDS ATTENTION
                  </span>
                </p>
              </div>

              <div className="bg-[#36393A] rounded-xl p-4 mt-5">
                <p className="text-sm font-semibold text-[#E0B2A7]">
                  Security protection activated
                </p>

                <p className="text-sm text-gray-300 mt-2 leading-6">
                  No repair has been executed. The incident
                  remains open and requires manual intervention
                  from the responsible management team.
                </p>
              </div>

              <button
                type="button"
                onClick={closeFinalNotice}
                className="w-full mt-6 rounded-xl bg-[#713A30] hover:bg-[#8B493B] text-white font-semibold py-3 transition"
              >
                Acknowledge
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Approvals;