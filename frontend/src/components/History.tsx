import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  CheckCircle2,
  Clock3,
  FileText,
  Search,
  ShieldCheck,
  CircleDot,
  RotateCcw,
  Info,
  AlertTriangle,
  ArrowUpRight,
  User,
  RefreshCw,
} from "lucide-react";
import { apiRequest, formatBackendDate, normalizeList } from "../lib/api";

type HistoryItem = {
  id: string;
  source: string;
  category: string;
  title: string;
  description: string;
  status: string;
  incident_id: string;
  incident_category: string;
  affected_device: string | null;
  administrator: string | null;
  administrator_role: string | null;
  decision: string | null;
  reason: string | null;
  timestamp: string;
};

type HistoryProps = {
  accessToken: string;
  onUnauthorized: () => void;
};

const filters = [
  "All",
  "Incident",
  "Approval",
  "Escalation",
  "Emergency Recovery",
  "Runbook",
  "Verification",
  "Audit",
];

function History({ accessToken, onUnauthorized }: HistoryProps) {
  const [historyData, setHistoryData] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");

  const fetchHistoryData = useCallback(async () => {
    const data = await apiRequest<unknown>(
      "/history",
      accessToken,
      {},
      onUnauthorized
    );
    return normalizeList<HistoryItem>(data);
  }, [accessToken, onUnauthorized]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      setHistoryData(await fetchHistoryData());
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load activity history from NerveNet."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchHistoryData]);

  useEffect(() => {
    let active = true;
    fetchHistoryData()
      .then((rows) => {
        if (!active) return;
        setHistoryData(rows);
        setLoadError("");
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load activity history from NerveNet."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchHistoryData]);

  const filteredHistory = useMemo(() => {
    return historyData.filter((item) => {
      const matchesFilter =
        activeFilter === "All" || item.category === activeFilter;

      const matchesType =
        typeFilter === "All" || item.incident_category === typeFilter;

      const searchText =
        `${item.title} ${item.description} ${item.incident_id} ${item.id} ${
          item.administrator ?? ""
        } ${item.administrator_role ?? ""} ${item.status} ${
          item.affected_device ?? ""
        }`.toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      return matchesFilter && matchesType && matchesSearch;
    });
  }, [historyData, activeFilter, search, typeFilter]);

  const successfulCount = historyData.filter((item) =>
    ["Resolved", "Verified", "Completed", "Approved", "Simulated"].includes(
      item.status
    )
  ).length;

  const pendingCount = historyData.filter(
    (item) => item.status === "Pending"
  ).length;

  const escalationCount = historyData.filter(
    (item) => item.category === "Escalation"
  ).length;

  const criticalCount = historyData.filter(
    (item) => item.incident_category === "Critical"
  ).length;

  const nonCriticalCount = historyData.filter(
    (item) => item.incident_category === "Non-Critical"
  ).length;

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "Resolved":
      case "Verified":
      case "Completed":
      case "Approved":
        return "bg-emerald-500/10 text-emerald-300 border-emerald-500/25";

      case "Rejected":
      case "Needs Attention":
      case "Recovery Failed":
        return "bg-red-500/10 text-red-300 border-red-500/25";

      case "Pending":
      case "Paused":
        return "bg-amber-500/10 text-amber-300 border-amber-500/25";

      case "Escalated":
        return "bg-orange-500/10 text-orange-300 border-orange-500/25";

      default:
        return "bg-[#8B493B]/20 text-[#D9A095] border-[#8B493B]/35";
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "Incident":
        return <CircleDot size={17} />;
      case "Approval":
        return <ShieldCheck size={17} />;
      case "Runbook":
        return <FileText size={17} />;
      case "Verification":
        return <CheckCircle2 size={17} />;
      case "Escalation":
        return <ArrowUpRight size={17} />;
      case "Emergency Recovery":
        return <AlertTriangle size={17} />;
      default:
        return <Activity size={17} />;
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* PAGE HEADER */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#C28A7C] text-xs font-semibold uppercase tracking-[0.18em] mb-3">
            <Activity size={15} />
            System Audit Records
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F1ED]">
            Activity History
          </h1>

          <p className="text-sm sm:text-base text-[#F3F1ED]/55 mt-2">
            Real audit trail of incident events, approval decisions,
            escalations, and runbook executions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadHistory()}
          disabled={loading}
          className="rounded-xl px-4 py-3 text-sm font-semibold bg-[#713A30]/50 border border-[#8B493B]/50 text-white hover:bg-[#713A30] disabled:opacity-50 inline-flex items-center gap-2 self-start lg:self-auto"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          {loading ? "Refreshing..." : "Refresh History"}
        </button>
      </section>

      {loadError && (
        <section
          className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200"
          role="alert"
        >
          {loadError}
        </section>
      )}

      {/* SUMMARY CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: "Total Activities",
            value: historyData.length,
            icon: <RotateCcw size={19} />,
          },
          {
            label: "Completed / Approved",
            value: successfulCount,
            icon: <CheckCircle2 size={19} />,
          },
          {
            label: "Approval Requests",
            value: pendingCount,
            icon: <Clock3 size={19} />,
          },
          {
            label: "Escalation Events",
            value: escalationCount,
            icon: <ArrowUpRight size={19} />,
          },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.07 }}
            className="glass-card rounded-2xl p-5 sm:p-6"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-[#F3F1ED]/60">
                {stat.label}
              </p>

              <div className="w-10 h-10 rounded-xl bg-[#8B493B]/20 border border-[#8B493B]/25 flex items-center justify-center text-[#C28A7C]">
                {stat.icon}
              </div>
            </div>

            <h2 className="text-3xl font-bold text-[#F3F1ED] mt-5 tabular-nums">
              {loading ? "—" : stat.value.toString().padStart(2, "0")}
            </h2>

            <div className="h-1 w-12 rounded-full bg-[#8B493B] mt-4" />
          </motion.div>
        ))}
      </section>

      {/* INCIDENT CLASSIFICATION SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="glass-card rounded-2xl p-5 border border-red-500/20">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-400">Critical Incident Records</p>
            <AlertTriangle size={20} className="text-red-300" />
          </div>

          <h2 className="text-3xl font-bold text-red-300 mt-3">
            {loading ? "—" : criticalCount.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Events associated with critical incidents
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 border border-emerald-500/20">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-400">
              Non-Critical Incident Records
            </p>
            <ShieldCheck size={20} className="text-emerald-300" />
          </div>

          <h2 className="text-3xl font-bold text-emerald-300 mt-3">
            {loading ? "—" : nonCriticalCount.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Events associated with non-critical incidents
          </p>
        </div>
      </section>

      {/* TIMELINE PANEL */}
      <section className="glass-card rounded-2xl p-4 sm:p-6 lg:p-7">
        {/* SEARCH AND TITLE */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 mb-7">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-[#8B493B]/20 flex items-center justify-center text-[#C28A7C]">
                <Activity size={18} />
              </div>

              <h2 className="text-lg font-bold text-[#F3F1ED]">
                Activity Timeline
              </h2>
            </div>

            <p className="text-sm text-[#F3F1ED]/50 mt-2">
              A live audit log of incident and approval workflow events
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              size={17}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#F3F1ED]/40"
            />

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search activity, admin, role, incident..."
              className="glass-input w-full rounded-xl pl-11 pr-4 py-3 text-sm text-[#F3F1ED] placeholder:text-[#F3F1ED]/35 outline-none focus:border-[#8B493B]/60"
            />
          </div>
        </div>

        {/* INCIDENT TYPE FILTER */}
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Incident classification
          </p>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {["All", "Critical", "Non-Critical", "UNKNOWN INCIDENT"].map(
              (filter) => (
                <button
                  type="button"
                  key={filter}
                  onClick={() => setTypeFilter(filter)}
                  aria-pressed={typeFilter === filter}
                  className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition ${
                    typeFilter === filter
                      ? "bg-[#8B493B] border-[#8B493B] text-[#F3F1ED]"
                      : "bg-[#292B2D]/35 border-white/[0.07] text-[#F3F1ED]/55 hover:bg-[#858987]/15 hover:text-[#F3F1ED]"
                  }`}
                >
                  {filter}
                </button>
              )
            )}
          </div>
        </div>

        {/* CATEGORY FILTERS */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-6">
          {filters.map((filter) => (
            <button
              type="button"
              key={filter}
              onClick={() => setActiveFilter(filter)}
              aria-pressed={activeFilter === filter}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition-all duration-200 ${
                activeFilter === filter
                  ? "bg-[#8B493B] border-[#8B493B] text-[#F3F1ED] shadow-lg shadow-black/10"
                  : "bg-[#292B2D]/35 border-white/[0.07] text-[#F3F1ED]/55 hover:bg-[#858987]/15 hover:text-[#F3F1ED]"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        {/* RESULT COUNT */}
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-4 mb-6">
          <p className="text-xs text-[#F3F1ED]/45">
            Showing{" "}
            <span className="text-[#F3F1ED] font-semibold">
              {filteredHistory.length}
            </span>{" "}
            activities
          </p>

          <span className="text-[10px] uppercase tracking-wider text-[#C28A7C] font-semibold">
            Database audit log
          </span>
        </div>

        {/* TIMELINE */}
        {loading ? (
          <div className="text-center py-12 text-gray-400">
            Loading audit history from backend...
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-5">
            <AnimatePresence mode="popLayout">
              {filteredHistory.length > 0 ? (
                filteredHistory.map((item, index) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{
                      duration: 0.2,
                      delay: Math.min(index * 0.02, 0.3),
                    }}
                    className="flex gap-3 sm:gap-4"
                  >
                    {/* TIMELINE ICON */}
                    <div className="flex flex-col items-center shrink-0">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
                          item.category === "Escalation"
                            ? "bg-orange-500/10 border-orange-500/25 text-orange-300"
                            : "bg-[#8B493B]/20 border-[#8B493B]/30 text-[#C28A7C]"
                        }`}
                      >
                        {getCategoryIcon(item.category)}
                      </div>

                      {index !== filteredHistory.length - 1 && (
                        <div className="w-px flex-1 min-h-12 bg-[#858987]/25 mt-2" />
                      )}
                    </div>

                    {/* EVENT DETAILS */}
                    <div className="flex-1 min-w-0 glass-panel rounded-xl p-4 sm:p-5 mb-1 transition-all duration-200 hover:border-[#8B493B]/30">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-[#F3F1ED] break-words">
                              {item.title}
                            </h3>

                            <span className="text-[10px] uppercase tracking-wider bg-[#858987]/10 border border-white/[0.07] text-[#F3F1ED]/60 px-2.5 py-1 rounded-full">
                              {item.category}
                            </span>
                          </div>

                          <p className="text-sm text-[#F3F1ED]/65 mt-2 leading-relaxed">
                            {item.description}
                          </p>

                          {item.reason && item.reason !== item.description && (
                            <p className="text-xs text-[#E0B2A7] mt-2">
                              Reason: {item.reason}
                            </p>
                          )}

                          {/* INCIDENT AND DEVICE */}
                          <div className="flex flex-wrap items-center gap-2 mt-4">
                            <span className="text-[11px] text-[#F3F1ED]/35">
                              {item.id}
                            </span>

                            <span className="w-1 h-1 rounded-full bg-[#858987]/50" />

                            <span className="text-[11px] text-[#C28A7C] font-medium">
                              {item.incident_id}
                            </span>

                            {item.affected_device && (
                              <>
                                <span className="w-1 h-1 rounded-full bg-[#858987]/50" />
                                <span className="text-[11px] text-gray-400">
                                  {item.affected_device}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 mt-3">
                            <User size={13} className="text-gray-500" />

                            <span className="text-xs text-gray-400">
                              {item.administrator || item.administrator_role
                                ? `Actor: ${
                                    item.administrator ?? "System"
                                  }${
                                    item.administrator_role
                                      ? ` (${item.administrator_role})`
                                      : ""
                                  }`
                                : "Actor: NerveNet System"}
                            </span>
                          </div>

                          <span
                            className={`inline-flex mt-3 text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                              item.incident_category === "Critical"
                                ? "bg-red-500/10 border-red-500/25 text-red-300"
                                : item.incident_category === "Non-Critical"
                                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                                : "bg-gray-500/10 border-gray-500/25 text-gray-300"
                            }`}
                          >
                            {item.incident_category}
                          </span>
                        </div>

                        {/* STATUS AND TIME */}
                        <div className="flex flex-row lg:flex-col lg:items-end items-center justify-between gap-3 shrink-0">
                          <span
                            className={`text-xs font-medium px-3 py-1.5 rounded-full border ${getStatusStyle(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>

                          <p className="text-xs text-[#F3F1ED]/40 whitespace-nowrap">
                            {formatBackendDate(item.timestamp)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center py-14"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#858987]/10 border border-white/[0.07] flex items-center justify-center mx-auto mb-4 text-[#C28A7C]">
                    <Search size={20} />
                  </div>

                  <p className="font-semibold text-[#F3F1ED]">
                    No activities found
                  </p>

                  <p className="text-sm text-[#F3F1ED]/45 mt-2">
                    Try another search term or filter.
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setActiveFilter("All");
                      setTypeFilter("All");
                    }}
                    className="mt-4 text-sm text-[#C28A7C] hover:text-white"
                  >
                    Clear filters
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* APPROVAL ESCALATION EXPLANATION */}
      <section className="glass-panel rounded-xl p-5">
        <div className="flex gap-3 items-start">
          <ArrowUpRight size={22} className="text-[#C28A7C] shrink-0" />

          <div>
            <h3 className="font-semibold text-[#F3F1ED]">
              Approval Escalation Workflow
            </h3>

            <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
              {[
                "Network Operator",
                "Senior Network Engineer",
                "Network Administrator",
                "System Manager",
              ].map((role, index) => (
                <div key={role} className="flex items-center gap-2">
                  <span className="bg-[#8B493B]/20 border border-[#8B493B]/30 rounded-lg px-3 py-2 text-[#E0B2A7]">
                    L{index + 1} · {role}
                  </span>

                  {index !== 3 && (
                    <ArrowUpRight size={14} className="text-gray-500" />
                  )}
                </div>
              ))}
            </div>

            <p className="text-sm text-[#F3F1ED]/55 mt-3 leading-relaxed">
              If an approval deadline expires, the backend escalation worker
              advances the request to the next active level. If the final level
              does not respond, the incident transitions to Needs Attention for
              manual intervention.
            </p>
          </div>
        </div>
      </section>

      {/* AUDIT NOTICE */}
      <section className="glass-panel rounded-xl p-5 flex gap-3 items-start">
        <div className="w-9 h-9 rounded-xl bg-[#8B493B]/20 flex items-center justify-center text-[#C28A7C] shrink-0">
          <Info size={18} />
        </div>

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">
            Backend Audit Integrity
          </h3>

          <p className="text-sm text-[#F3F1ED]/55 mt-1 leading-relaxed">
            All records displayed above are queried directly from the NerveNet
            SQLite audit tables (`incident_history`, `approval_history`,
            `runbook_executions`, and `approval_config_audit`).
          </p>
        </div>
      </section>
    </div>
  );
}

export default History;
