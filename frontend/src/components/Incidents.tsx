import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import SeverityBadge, { type Severity } from "./SeverityBadge";
import ExplainSimply from "./ExplainSimply";

type IncidentType = "Critical" | "Non-Critical";

type Incident = {
  id: string;
  title: string;
  device: string;
  severity: Severity;
  status: string;
  description: string;
  detected: string;
  category: string;
  incidentType: IncidentType;
  businessImpact: string;
  approvalRequired: boolean;
  automationAllowed: boolean;
};

const initialIncidents: Incident[] = [
  {
    id: "INC-1042",
    title: "Core switch uplink unreachable",
    device: "lab-sw-01",
    severity: "High",
    status: "Waiting for approval",
    description:
      "The monitoring system detected that the core switch uplink is unreachable. Network connectivity may be affected.",
    detected: "Today · 10:42 AM",
    category: "Network",
    incidentType: "Critical",
    businessImpact:
      "Could interrupt important network operations and affect connected systems.",
    approvalRequired: true,
    automationAllowed: false,
  },
  {
    id: "INC-1041",
    title: "VPN tunnel health check failed",
    device: "lab-rtr-02",
    severity: "Critical",
    status: "Investigating",
    description:
      "The VPN tunnel health check reported a connection failure. Remote connectivity may be interrupted.",
    detected: "Today · 09:35 AM",
    category: "Connectivity",
    incidentType: "Critical",
    businessImpact:
      "Could interrupt remote access and affect business operations.",
    approvalRequired: true,
    automationAllowed: false,
  },
  {
    id: "INC-1039",
    title: "Packet loss detected on test endpoint",
    device: "lab-host-02",
    severity: "Medium",
    status: "Resolved",
    description:
      "The test endpoint experienced packet loss. The simulated connectivity verification subsequently passed.",
    detected: "Yesterday · 02:10 PM",
    category: "Performance",
    incidentType: "Non-Critical",
    businessImpact:
      "Limited impact on a test endpoint. No major business impact is currently indicated.",
    approvalRequired: false,
    automationAllowed: true,
  },
];

const severityFilters = ["All", "Critical", "High", "Medium", "Low"];

const typeFilters = ["All", "Critical", "Non-Critical"];

function Incidents() {
  const [incidents] = useState(initialIncidents);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [selectedIncident, setSelectedIncident] =
    useState<Incident | null>(null);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((incident) => {
      const matchesSeverity =
        severityFilter === "All" ||
        incident.severity === severityFilter;

      const matchesType =
        typeFilter === "All" ||
        incident.incidentType === typeFilter;

      const searchContent =
        `${incident.id} ${incident.title} ${incident.device} ${incident.status} ${incident.incidentType}`.toLowerCase();

      const matchesSearch = searchContent.includes(
        search.toLowerCase()
      );

      return matchesSeverity && matchesType && matchesSearch;
    });
  }, [incidents, search, severityFilter, typeFilter]);

  const getStatusStyle = (status: string) => {
    if (status === "Resolved") {
      return "text-[#C28A7C]";
    }

    if (status === "Waiting for approval") {
      return "text-[#E0B2A7]";
    }

    return "text-[#B5B5B0]";
  };

  const getIncidentTypeStyle = (type: IncidentType) => {
    if (type === "Critical") {
      return "bg-red-500/10 border-red-500/30 text-red-300";
    }

    return "bg-emerald-500/10 border-emerald-500/30 text-emerald-300";
  };

  const criticalCount = incidents.filter(
    (item) => item.incidentType === "Critical"
  ).length;

  const nonCriticalCount = incidents.filter(
    (item) => item.incidentType === "Non-Critical"
  ).length;

  return (
    <div className="space-y-6 sm:space-y-8">

      {/* PAGE HEADER */}
      <section>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#C28A7C] font-semibold mb-2">
              Operations / Monitoring
            </p>

            <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F1ED]">
              Incident Management
            </h1>

            <p className="text-sm sm:text-base text-gray-400 mt-2">
              Monitor, classify and manage infrastructure incidents.
            </p>
          </div>

          <div className="glass-card rounded-xl px-4 py-3">
            <p className="text-xs text-gray-500 tracking-wider">
              ENVIRONMENT
            </p>

            <p className="text-sm font-medium text-[#F3F1ED] mt-1">
              Demo infrastructure
            </p>
          </div>
        </div>
      </section>

      {/* INCIDENT CATEGORY SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-5 border border-red-500/20"
        >
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm text-gray-400">
                Critical Incidents
              </p>

              <h2 className="text-3xl font-bold text-red-300 mt-3">
                {criticalCount.toString().padStart(2, "0")}
              </h2>

              <p className="text-xs text-gray-500 mt-2">
                Human approval mandatory
              </p>
            </div>

            <span className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-xl">
              ⚠
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="glass-card rounded-2xl p-5 border border-emerald-500/20"
        >
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm text-gray-400">
                Non-Critical Incidents
              </p>

              <h2 className="text-3xl font-bold text-emerald-300 mt-3">
                {nonCriticalCount.toString().padStart(2, "0")}
              </h2>

              <p className="text-xs text-gray-500 mt-2">
                Eligible for approved safe runbooks
              </p>
            </div>

            <span className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-xl">
              ✓
            </span>
          </div>
        </motion.div>

      </section>

      {/* GENERAL SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            label: "Total Incidents",
            value: incidents.length,
            icon: "◉",
          },
          {
            label: "Active Incidents",
            value: incidents.filter(
              (item) => item.status !== "Resolved"
            ).length,
            icon: "⚠",
          },
          {
            label: "Resolved",
            value: incidents.filter(
              (item) => item.status === "Resolved"
            ).length,
            icon: "✓",
          },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.08 }}
            className="glass-card rounded-2xl p-5 text-[#F3F1ED]"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-gray-400">
                {stat.label}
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

      {/* INCIDENT LIST */}
      <section className="glass-card rounded-2xl p-4 sm:p-6 text-[#F3F1ED]">

        {/* SEARCH */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-bold">
              Detected Incidents
            </h2>

            <p className="text-sm text-gray-400 mt-1">
              Review and classify detected infrastructure events.
            </p>
          </div>

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search incidents or devices..."
            aria-label="Search incidents or devices"
            className="glass-input w-full lg:w-80 px-4 py-3 rounded-xl text-sm outline-none"
          />
        </div>

        {/* INCIDENT TYPE FILTER */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Filter by incident type
          </p>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {typeFilters.map((filter) => (
              <button
                type="button"
                key={filter}
                onClick={() => setTypeFilter(filter)}
                aria-pressed={typeFilter === filter}
                className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition ${
                  typeFilter === filter
                    ? "bg-[#713A30]/80 border-[#8B493B] text-white"
                    : "bg-[#202224]/50 border-white/[0.08] text-gray-400 hover:bg-[#36393A]"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* SEVERITY FILTER */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Filter by severity
          </p>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {severityFilters.map((filter) => (
              <button
                type="button"
                key={filter}
                onClick={() => setSeverityFilter(filter)}
                aria-pressed={severityFilter === filter}
                className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition ${
                  severityFilter === filter
                    ? "bg-[#713A30]/80 border-[#8B493B] text-white"
                    : "bg-[#202224]/50 border-white/[0.08] text-gray-400 hover:bg-[#36393A]"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* INCIDENT CARDS */}
        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {filteredIncidents.length > 0 ? (
              filteredIncidents.map((incident, index) => (
                <motion.article
                  key={incident.id}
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

                    {/* INCIDENT TITLE AND BADGES */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">
                          {incident.id} · {incident.device}
                        </p>

                        <h3 className="text-base sm:text-lg font-bold mt-2 text-[#F3F1ED] break-words">
                          {incident.title}
                        </h3>

                        <p className="text-sm text-gray-400 mt-2">
                          {incident.category}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2 self-start">
                        <SeverityBadge
                          severity={incident.severity}
                        />

                        <span
                          className={`px-3 py-1.5 rounded-full border text-xs font-semibold ${getIncidentTypeStyle(
                            incident.incidentType
                          )}`}
                        >
                          {incident.incidentType}
                        </span>
                      </div>
                    </div>

                    {/* APPROVAL AND AUTOMATION INFO */}
                    <div className="flex flex-wrap gap-2">
                      {incident.approvalRequired ? (
                        <span className="text-xs px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300">
                          Human approval required
                        </span>
                      ) : (
                        <span className="text-xs px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                          No mandatory approval indicated
                        </span>
                      )}

                      {incident.automationAllowed ? (
                        <span className="text-xs px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                          Safe runbook eligible
                        </span>
                      ) : (
                        <span className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-gray-400">
                          Automatic repair disabled
                        </span>
                      )}
                    </div>

                    {/* STATUS AND ACTION */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                      <div>
                        <p className="text-xs text-gray-500">
                          STATUS
                        </p>

                        <p
                          className={`text-sm font-semibold mt-1 ${getStatusStyle(
                            incident.status
                          )}`}
                        >
                          {incident.status}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <p className="text-xs text-gray-400">
                          {incident.detected}
                        </p>

                        <button
                          type="button"
                          onClick={() => setSelectedIncident(incident)}
                          className="w-full sm:w-auto px-4 py-2 rounded-lg bg-[#713A30]/75 border border-[#8B493B]/60 text-white text-sm font-medium hover:bg-[#713A30] transition"
                        >
                          View Details →
                        </button>
                      </div>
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
                  ◉
                </div>

                <p className="text-lg font-semibold mt-4">
                  No incidents found
                </p>

                <p className="text-sm text-gray-400 mt-2">
                  Try a different search or filter.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSeverityFilter("All");
                    setTypeFilter("All");
                  }}
                  className="mt-4 text-sm text-[#C28A7C] hover:text-white transition"
                >
                  Clear filters
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* SAFETY NOTICE */}
      <section className="glass-card rounded-xl p-5 flex gap-3">
        <span className="text-xl text-[#C28A7C]">🛡️</span>

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">
            Incident Safety
          </h3>

          <p className="text-sm text-gray-400 mt-1">
            Critical incidents always require human approval. Non-critical
            incidents are eligible for automatic repair only when an
            approved and safe runbook explicitly permits it. This demo
            does not execute network commands.
          </p>
        </div>
      </section>

      {/* INCIDENT DETAILS MODAL */}
      <AnimatePresence>
        {selectedIncident && (
          <motion.div
            className="fixed inset-0 z-[100] bg-[#202224]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedIncident(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="incident-modal-title"
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-xl max-h-[90vh] overflow-y-auto glass-modal rounded-2xl p-5 sm:p-7 text-white"
            >

              {/* MODAL HEADER */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-gray-400">
                    {selectedIncident.id}
                  </p>

                  <h2
                    id="incident-modal-title"
                    className="text-xl sm:text-2xl font-bold mt-2"
                  >
                    {selectedIncident.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedIncident(null)}
                  aria-label="Close incident details"
                  className="w-9 h-9 shrink-0 rounded-lg bg-white/[0.07] border border-white/[0.08] hover:bg-white/[0.14] transition"
                >
                  ✕
                </button>
              </div>

              {/* BADGES */}
              <div className="flex flex-wrap items-center gap-2 mt-5">
                <SeverityBadge severity={selectedIncident.severity} />

                <span
                  className={`px-3 py-1.5 rounded-full border text-xs font-semibold ${getIncidentTypeStyle(
                    selectedIncident.incidentType
                  )}`}
                >
                  {selectedIncident.incidentType}
                </span>

                <span className="px-3 py-1.5 rounded-full bg-white/[0.07] border border-white/[0.08] text-xs text-gray-300">
                  {selectedIncident.category}
                </span>
              </div>

              {/* INCIDENT DESCRIPTION */}
              <div className="mt-6">
                <p className="text-xs text-gray-400 uppercase tracking-wider">
                  Technical Description
                </p>

                <p className="text-sm text-gray-200 mt-2 leading-relaxed">
                  {selectedIncident.description}
                </p>
              </div>

              {/* EXPLAIN IT SIMPLY */}
              <div className="mt-6">
                <ExplainSimply
                  title={selectedIncident.title}
                  device={selectedIncident.device}
                  severity={selectedIncident.severity}
                  description={selectedIncident.description}
                />
              </div>

              {/* BUSINESS IMPACT */}
              <div className="mt-6 bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                <p className="text-xs text-gray-400 uppercase tracking-wider">
                  Business Impact
                </p>

                <p className="text-sm text-gray-200 mt-2 leading-relaxed">
                  {selectedIncident.businessImpact}
                </p>
              </div>

              {/* APPROVAL AND AUTOMATION POLICY */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">
                    HUMAN APPROVAL
                  </p>

                  <p className="text-sm font-semibold mt-2">
                    {selectedIncident.approvalRequired
                      ? "Mandatory"
                      : "Not mandatory for this demo classification"}
                  </p>
                </div>

                <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">
                    AUTOMATIC REPAIR
                  </p>

                  <p className="text-sm font-semibold mt-2">
                    {selectedIncident.automationAllowed
                      ? "Only through an approved safe runbook"
                      : "Disabled"}
                  </p>
                </div>
              </div>

              {/* DEVICE AND STATUS */}
              <div className="space-y-5 mt-7">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4">
                    <p className="text-xs text-gray-400">
                      Affected Device
                    </p>

                    <p className="font-semibold mt-2">
                      {selectedIncident.device}
                    </p>
                  </div>

                  <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4">
                    <p className="text-xs text-gray-400">
                      Current Status
                    </p>

                    <p className={`font-semibold mt-2 ${getStatusStyle(selectedIncident.status)}`}>
                      {selectedIncident.status}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-gray-400">
                    DETECTED
                  </p>

                  <p className="text-sm mt-2">
                    {selectedIncident.detected}
                  </p>
                </div>
              </div>

              {/* RECOMMENDED ACTION */}
              <div className="bg-[#713A30]/15 border border-[#8B493B]/35 rounded-xl p-4 mt-7">
                <p className="text-sm font-semibold">
                  Recommended next step
                </p>

                <p className="text-sm text-gray-300 mt-2">
                  {selectedIncident.incidentType === "Critical"
                    ? "Escalate for human review and obtain the required approval before any repair."
                    : "Review the matching runbook. Automatic repair is permitted only if that runbook is approved and explicitly marked safe."}
                </p>
              </div>

              {/* CLOSE BUTTON */}
              <button
                type="button"
                onClick={() => setSelectedIncident(null)}
                className="w-full mt-6 bg-[#713A30] hover:bg-[#8B493B] text-white font-medium rounded-xl py-3 transition"
              >
                Close Details
              </button>

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Incidents;