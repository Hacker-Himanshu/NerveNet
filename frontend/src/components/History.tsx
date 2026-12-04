import { useMemo, useState } from "react";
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
} from "lucide-react";

type HistoryItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  time: string;
  incident: string;
  incidentType: "Critical" | "Non-Critical";
  actor: string;
};

const historyData: HistoryItem[] = [
  {
    id: "H-001",
    title: "Incident detected",
    description: "Core switch uplink became unreachable.",
    category: "Incident",
    status: "Detected",
    time: "Today · 10:42 AM",
    incident: "INC-1042",
    incidentType: "Critical",
    actor: "NerveNet Monitoring",
  },
  {
    id: "H-002",
    title: "Human approval requested",
    description: "Switch uplink health check submitted for approval.",
    category: "Approval",
    status: "Pending",
    time: "Today · 10:44 AM",
    incident: "INC-1042",
    incidentType: "Critical",
    actor: "NerveNet Automation",
  },
  {
    id: "H-003",
    title: "Approval escalated to Level 2",
    description:
      "Network Operator did not respond before the deadline. Request forwarded to Senior Network Engineer.",
    category: "Escalation",
    status: "Escalated",
    time: "Today · 10:45 AM",
    incident: "INC-1042",
    incidentType: "Critical",
    actor: "NerveNet Escalation System",
  },
  {
    id: "H-004",
    title: "VPN health check completed",
    description: "VPN tunnel health check reported a connection failure.",
    category: "Runbook",
    status: "Completed",
    time: "Today · 09:35 AM",
    incident: "INC-1041",
    incidentType: "Critical",
    actor: "NerveNet Diagnostics",
  },
  {
    id: "H-005",
    title: "Approval rejected",
    description:
      "Restart VPN tunnel service was rejected by the reviewer.",
    category: "Approval",
    status: "Rejected",
    time: "Yesterday · 04:20 PM",
    incident: "INC-1041",
    incidentType: "Critical",
    actor: "Senior Network Engineer",
  },
  {
    id: "H-006",
    title: "Endpoint connectivity verified",
    description:
      "Connectivity test completed successfully in the demo environment.",
    category: "Verification",
    status: "Verified",
    time: "Yesterday · 02:15 PM",
    incident: "INC-1039",
    incidentType: "Non-Critical",
    actor: "NerveNet Diagnostics",
  },
  {
    id: "H-007",
    title: "Packet loss incident resolved",
    description: "The simulated endpoint returned to normal status.",
    category: "Incident",
    status: "Resolved",
    time: "Yesterday · 02:10 PM",
    incident: "INC-1039",
    incidentType: "Non-Critical",
    actor: "NerveNet Monitoring",
  },
  {
    id: "H-008",
    title: "Final approval timeout",
    description:
      "System Manager did not respond before the final deadline. Incident remains open and requires manual intervention. No repair was executed.",
    category: "Escalation",
    status: "Needs Attention",
    time: "Yesterday · 05:00 PM",
    incident: "INC-1038",
    incidentType: "Critical",
    actor: "NerveNet Escalation System",
  },
];

const filters = [
  "All",
  "Incident",
  "Approval",
  "Escalation",
  "Runbook",
  "Verification",
];

function History() {
  const [activeFilter, setActiveFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");

  const filteredHistory = useMemo(() => {
    return historyData.filter((item) => {
      const matchesFilter =
        activeFilter === "All" ||
        item.category === activeFilter;

      const matchesType =
        typeFilter === "All" ||
        item.incidentType === typeFilter;

      const searchText =
        `${item.title} ${item.description} ${item.incident} ${item.id} ${item.actor} ${item.status}`.toLowerCase();

      const matchesSearch = searchText.includes(
        search.toLowerCase()
      );

      return matchesFilter && matchesType && matchesSearch;
    });
  }, [activeFilter, search, typeFilter]);

  const successfulCount = historyData.filter((item) =>
    ["Resolved", "Verified", "Completed"].includes(item.status)
  ).length;

  const pendingCount = historyData.filter(
    (item) => item.status === "Pending"
  ).length;

  const escalationCount = historyData.filter(
    (item) => item.category === "Escalation"
  ).length;

  const criticalCount = historyData.filter(
    (item) => item.incidentType === "Critical"
  ).length;

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "Resolved":
      case "Verified":
      case "Completed":
        return "bg-emerald-500/10 text-emerald-300 border-emerald-500/25";

      case "Rejected":
      case "Needs Attention":
        return "bg-red-500/10 text-red-300 border-red-500/25";

      case "Pending":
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

      default:
        return <Activity size={17} />;
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">

      {/* PAGE HEADER */}
      <section>
        <div className="flex items-center gap-2 text-[#C28A7C] text-xs font-semibold uppercase tracking-[0.18em] mb-3">
          <Activity size={15} />
          System Records
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F1ED]">
          Activity History
        </h1>

        <p className="text-sm sm:text-base text-[#F3F1ED]/55 mt-2">
          Track incidents, approvals, escalations, runbook activity and verification.
        </p>
      </section>

      {/* SUMMARY CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: "Total Activities",
            value: historyData.length,
            icon: <RotateCcw size={19} />,
          },
          {
            label: "Successful Activities",
            value: successfulCount,
            icon: <CheckCircle2 size={19} />,
          },
          {
            label: "Pending Activities",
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
              {stat.value.toString().padStart(2, "0")}
            </h2>

            <div className="h-1 w-12 rounded-full bg-[#8B493B] mt-4" />
          </motion.div>
        ))}
      </section>

      {/* INCIDENT CLASSIFICATION SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="glass-card rounded-2xl p-5 border border-red-500/20">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-400">
              Critical Incident Records
            </p>
            <AlertTriangle size={20} className="text-red-300" />
          </div>

          <h2 className="text-3xl font-bold text-red-300 mt-3">
            {criticalCount.toString().padStart(2, "0")}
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
            {historyData.length - criticalCount}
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
              A record of incident and approval workflow events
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
              placeholder="Search activity, role or incident..."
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
            {["All", "Critical", "Non-Critical"].map((filter) => (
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
            ))}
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
            Demo records
          </span>
        </div>

        {/* TIMELINE */}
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
                    delay: index * 0.04,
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

                        <p className="text-sm text-[#F3F1ED]/60 mt-2 leading-relaxed">
                          {item.description}
                        </p>

                        {/* INCIDENT AND ACTOR */}
                        <div className="flex flex-wrap items-center gap-2 mt-4">
                          <span className="text-[11px] text-[#F3F1ED]/35">
                            {item.id}
                          </span>

                          <span className="w-1 h-1 rounded-full bg-[#858987]/50" />

                          <span className="text-[11px] text-[#C28A7C] font-medium">
                            {item.incident}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-3">
                          <User size={13} className="text-gray-500" />

                          <span className="text-xs text-gray-400">
                            Responsible: {item.actor}
                          </span>
                        </div>

                        {/* INCIDENT TYPE */}
                        <span
                          className={`inline-flex mt-3 text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                            item.incidentType === "Critical"
                              ? "bg-red-500/10 border-red-500/25 text-red-300"
                              : "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                          }`}
                        >
                          {item.incidentType}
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
                          {item.time}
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
      </section>

      {/* APPROVAL ESCALATION EXPLANATION */}
      <section className="glass-panel rounded-xl p-5">
        <div className="flex gap-3 items-start">
          <ArrowUpRight
            size={22}
            className="text-[#C28A7C] shrink-0"
          />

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
                    <ArrowUpRight
                      size={14}
                      className="text-gray-500"
                    />
                  )}
                </div>
              ))}
            </div>

            <p className="text-sm text-[#F3F1ED]/55 mt-3 leading-relaxed">
              If an approval deadline expires, the request moves to the
              next authorized level. If the final level does not respond,
              the incident remains open and requires manual intervention.
              No repair should be executed without the required authorization.
            </p>
          </div>
        </div>
      </section>

      {/* SAFETY NOTICE */}
      <section className="glass-panel rounded-xl p-5 flex gap-3 items-start">
        <div className="w-9 h-9 rounded-xl bg-[#8B493B]/20 flex items-center justify-center text-[#C28A7C] shrink-0">
          <Info size={18} />
        </div>

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">
            Demo History
          </h3>

          <p className="text-sm text-[#F3F1ED]/55 mt-1 leading-relaxed">
            These records are sample events for demonstration. Actual
            activity logs, timestamps, responsible users and escalation
            records must come from the backend audit database.
          </p>
        </div>
      </section>
    </div>
  );
}

export default History;