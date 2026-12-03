
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

type Approval = {
  id: string;
  incident: string;
  title: string;
  device: string;
  risk: "Low" | "Medium" | "High";
  description: string;
  requestedAt: string;
  status: "Pending" | "Approved" | "Rejected";
};

const initialApprovals: Approval[] = [
  {
    id: "APR-001",
    incident: "INC-1042",
    title: "Run switch uplink health check",
    device: "lab-sw-01",
    risk: "Medium",
    description:
      "Check the switch uplink interface status, connectivity and error counters.",
    requestedAt: "Today · 10:44 AM",
    status: "Pending",
  },
  {
    id: "APR-002",
    incident: "INC-1041",
    title: "Restart VPN tunnel service",
    device: "lab-rtr-02",
    risk: "High",
    description:
      "Restart the VPN tunnel service to attempt recovery of the failed connection.",
    requestedAt: "Today · 09:40 AM",
    status: "Pending",
  },
  {
    id: "APR-003",
    incident: "INC-1038",
    title: "Run endpoint connectivity test",
    device: "lab-host-03",
    risk: "Low",
    description:
      "Perform a predefined connectivity test against the affected endpoint.",
    requestedAt: "Yesterday · 03:15 PM",
    status: "Pending",
  },
];

function Approvals() {
  const [approvals, setApprovals] = useState(initialApprovals);
  const [selectedApproval, setSelectedApproval] =
    useState<Approval | null>(null);
  const [confirmation, setConfirmation] =
    useState<"Approved" | "Rejected" | null>(null);
  const [activeFilter, setActiveFilter] = useState("All");

  const filteredApprovals = useMemo(() => {
    if (activeFilter === "All") return approvals;

    return approvals.filter(
      (approval) => approval.status === activeFilter
    );
  }, [approvals, activeFilter]);

  const pendingCount = approvals.filter(
    (item) => item.status === "Pending"
  ).length;

  const approvedCount = approvals.filter(
    (item) => item.status === "Approved"
  ).length;

  const rejectedCount = approvals.filter(
    (item) => item.status === "Rejected"
  ).length;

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

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "Approved":
        return "bg-[#36393A]/80 text-[#F3F1ED] border-[#858987]/30";
      case "Rejected":
        return "bg-[#713A30]/35 text-[#E0B2A7] border-[#8B493B]/40";
      default:
        return "bg-[#202224]/70 text-[#C28A7C] border-[#8B493B]/30";
    }
  };

  const openConfirmation = (
    approval: Approval,
    decision: "Approved" | "Rejected"
  ) => {
    setSelectedApproval(approval);
    setConfirmation(decision);
  };

  const closeModal = () => {
    setSelectedApproval(null);
    setConfirmation(null);
  };

  const confirmDecision = () => {
    if (!selectedApproval || !confirmation) return;

    setApprovals((current) =>
      current.map((approval) =>
        approval.id === selectedApproval.id
          ? { ...approval, status: confirmation }
          : approval
      )
    );

    closeModal();
  };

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

          <p className="text-sm sm:text-base text-gray-400 mt-2">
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
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
      <section className="bg-[#713A30]/15 backdrop-blur-xl border border-[#8B493B]/35 rounded-xl p-4 sm:p-5 flex gap-3">
        <span className="text-xl text-[#C28A7C]">🛡️</span>

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">
            Human-in-the-loop protection
          </h3>

          <p className="text-sm text-gray-300 mt-1">
            Sensitive operations must be reviewed before execution.
            Approval decisions in this demo update only the frontend state.
          </p>
        </div>
      </section>

      {/* APPROVAL LIST */}
      <section className="glass-card text-[#F3F1ED] rounded-2xl p-4 sm:p-6">

        <div className="mb-6">
          <h2 className="text-lg font-bold">
            Requested Actions
          </h2>

          <p className="text-sm text-gray-400 mt-1">
            Review the action details and associated risks.
          </p>
        </div>

        {/* FILTERS */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-5">
          {["All", "Pending", "Approved", "Rejected"].map(
            (filter) => (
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
            )
          )}
        </div>

        {/* APPROVAL CARDS */}
        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {filteredApprovals.length > 0 ? (
              filteredApprovals.map((approval, index) => (
                <motion.article
                  key={approval.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{
                    duration: 0.2,
                    delay: index * 0.04,
                  }}
                  className="bg-[#202224]/45 backdrop-blur-xl border border-white/[0.09] rounded-xl p-4 sm:p-5 hover:bg-[#36393A]/60 hover:border-white/[0.16] transition-all duration-300"
                >
                  <div className="flex flex-col gap-4">

                    {/* TITLE */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">
                          {approval.id} · {approval.incident}
                        </p>

                        <h3 className="text-base sm:text-lg font-bold mt-2 break-words text-[#F3F1ED]">
                          {approval.title}
                        </h3>

                        <p className="text-sm text-gray-400 mt-2">
                          Device: {approval.device}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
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
                      </div>
                    </div>

                    {/* DESCRIPTION */}
                    <p className="text-sm text-gray-300 leading-relaxed">
                      {approval.description}
                    </p>

                    {/* FOOTER AND ACTIONS */}
                    <div className="border-t border-white/[0.08] pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
                  </div>
                </motion.article>
              ))
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-12"
              >
                <div className="w-14 h-14 rounded-2xl bg-[#36393A]/60 border border-white/[0.08] flex items-center justify-center mx-auto text-2xl text-[#C28A7C]">
                  ✓
                </div>

                <p className="font-semibold mt-4">
                  No approvals found
                </p>

                <p className="text-sm text-gray-400 mt-2">
                  Try another filter.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* TWO-STEP CONFIRMATION MODAL */}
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

              {/* MODAL HEADER */}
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

              {/* REQUESTED ACTION */}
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

                <span
                  className={`inline-block mt-3 px-3 py-1 rounded-full border text-xs font-semibold ${getRiskStyle(
                    selectedApproval.risk
                  )}`}
                >
                  {selectedApproval.risk} Risk
                </span>
              </div>

              {/* SAFETY INFORMATION */}
              <div className="bg-[#713A30]/15 border border-[#8B493B]/35 rounded-xl p-4 mt-5">
                <p className="text-sm font-semibold">
                  Important safety information
                </p>

                <p className="text-sm text-gray-300 mt-2">
                  {confirmation === "Approved"
                    ? "You are recording approval for this predefined action. This demo does not execute the operation or verify a repair."
                    : "You are rejecting this requested action. No operation will be executed by this demo."}
                </p>
              </div>

              {/* CONFIRMATION BUTTONS */}
              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 px-4 py-3 rounded-xl bg-[#36393A]/80 border border-white/[0.08] hover:bg-[#414345] text-white font-medium transition"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={confirmDecision}
                  className="flex-1 px-4 py-3 rounded-xl bg-[#713A30] hover:bg-[#8B493B] text-white font-semibold transition"
                >
                  Confirm {confirmation}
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
