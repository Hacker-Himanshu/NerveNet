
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
} from "lucide-react";

type HistoryItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  time: string;
  incident: string;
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
  },
  {
    id: "H-002",
    title: "Human approval requested",
    description: "Switch uplink health check submitted for approval.",
    category: "Approval",
    status: "Pending",
    time: "Today · 10:44 AM",
    incident: "INC-1042",
  },
  {
    id: "H-003",
    title: "VPN health check completed",
    description: "VPN tunnel health check reported a connection failure.",
    category: "Runbook",
    status: "Completed",
    time: "Today · 09:35 AM",
    incident: "INC-1041",
  },
  {
    id: "H-004",
    title: "Approval rejected",
    description: "Restart VPN tunnel service was rejected by the reviewer.",
    category: "Approval",
    status: "Rejected",
    time: "Yesterday · 04:20 PM",
    incident: "INC-1041",
  },
  {
    id: "H-005",
    title: "Endpoint connectivity verified",
    description:
      "Connectivity test completed successfully in the demo environment.",
    category: "Verification",
    status: "Verified",
    time: "Yesterday · 02:15 PM",
    incident: "INC-1039",
  },
  {
    id: "H-006",
    title: "Packet loss incident resolved",
    description: "The simulated endpoint returned to normal status.",
    category: "Incident",
    status: "Resolved",
    time: "Yesterday · 02:10 PM",
    incident: "INC-1039",
  },
];

const filters = [
  "All",
  "Incident",
  "Approval",
  "Runbook",
  "Verification",
];

function History() {
  const [activeFilter, setActiveFilter] = useState("All");
  const [search, setSearch] = useState("");

  const filteredHistory = useMemo(() => {
    return historyData.filter((item) => {
      const matchesFilter =
        activeFilter === "All" || item.category === activeFilter;

      const searchText =
        `${item.title} ${item.description} ${item.incident} ${item.id}`.toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      return matchesFilter && matchesSearch;
    });
  }, [activeFilter, search]);

  const successfulCount = historyData.filter((item) =>
    ["Resolved", "Verified", "Completed"].includes(item.status)
  ).length;

  const pendingCount = historyData.filter(
    (item) => item.status === "Pending"
  ).length;

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "Resolved":
      case "Verified":
      case "Completed":
        return "bg-[#858987]/15 text-[#F3F1ED] border-[#858987]/25";

      case "Rejected":
        return "bg-[#8B493B]/25 text-[#E2B0A5] border-[#8B493B]/40";

      case "Pending":
        return "bg-[#858987]/20 text-[#F3F1ED] border-[#858987]/30";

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
          Track incident events, approvals, runbook activity and verification.
        </p>
      </section>

      {/* SUMMARY CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              A chronological record of system activity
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
              placeholder="Search activity or incident..."
              className="glass-input w-full rounded-xl pl-11 pr-4 py-3 text-sm text-[#F3F1ED] placeholder:text-[#F3F1ED]/35 outline-none focus:border-[#8B493B]/60"
            />
          </div>
        </div>

        {/* FILTERS */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-6">
          {filters.map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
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
                    <div className="w-10 h-10 rounded-xl bg-[#8B493B]/20 border border-[#8B493B]/30 text-[#C28A7C] flex items-center justify-center">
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

                        <div className="flex flex-wrap items-center gap-2 mt-4">
                          <span className="text-[11px] text-[#F3F1ED]/35">
                            {item.id}
                          </span>

                          <span className="w-1 h-1 rounded-full bg-[#858987]/50" />

                          <span className="text-[11px] text-[#C28A7C] font-medium">
                            {item.incident}
                          </span>
                        </div>
                      </div>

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
              </motion.div>
            )}
          </AnimatePresence>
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
            These records are sample events for demonstration. Actual activity
            logs will be available when connected to live data.
          </p>
        </div>
      </section>
    </div>
  );
}

export default History;
