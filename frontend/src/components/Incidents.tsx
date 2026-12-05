import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import SeverityBadge, { type Severity } from "./SeverityBadge";
import ExplainSimply from "./ExplainSimply";
import {
  apiRequest,
  formatBackendDate,
  normalizeList,
  type EmergencyRecoveryInfo,
  type UserRole,
} from "../lib/api";

type IncidentType = "Critical" | "Non-Critical" | "UNKNOWN INCIDENT";

type IncidentHistoryEvent = {
  event_type: string;
  details: string | null;
  created_at: string;
};

type ApiIncident = {
  incident_id: string;
  summary: string;
  affected_device: string | null;
  alert_type: string | null;
  severity: string | null;
  incident_category: string;
  risk_level: string;
  approval_type: string;
  recommended_action: string | null;
  automatic_execution_enabled: boolean;
  proposed_runbook: string | null;
  evidence: string | null;
  status: string;
  repeat_count?: number;
  decision?: string | null;
  decision_reason?: string | null;
  result?: string | null;
  created_at: string;
  updated_at?: string;
  history?: IncidentHistoryEvent[];
  emergency_recovery?: EmergencyRecoveryInfo | null;
};

type Incident = {
  id: string;
  title: string;
  device: string;
  severity: Severity;
  status: string;
  description: string;
  detected: string;
  updatedAt: string;
  category: string;
  incidentType: IncidentType;
  riskLevel: string;
  approvalType: string;
  approvalRequired: boolean;
  automationAllowed: boolean;
  recommendedAction: string;
  runbookId: string | null;
  repeatCount: number;
  decision: string | null;
  decisionReason: string | null;
  result: string | null;
  emergencyRecovery: EmergencyRecoveryInfo | null;
};

type LabScenario = {
  scenario_id: string;
  problem_number: number;
  title: string;
  device: string;
  alert_type: string;
  severity: string;
  runbook_id: string;
  summary: string;
};

type AiDiagnosisResult = {
  incident_id: string;
  provider: string;
  model: string;
  used_gemini: boolean;
  root_cause: string;
  recommended_action: string;
  safety_assessment: string;
  confidence: string;
  fallback_reason: string | null;
};

type IncidentsProps = {
  accessToken: string;
  userRole: UserRole;
  onUnauthorized: () => void;
  onNavigateToApprovals?: (approvalId?: number) => void;
  onDataChanged?: () => void;
};

function mapSeverity(value: string | null): Severity {
  const severityMap: Record<string, Severity> = {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
    warning: "Warning",
  };

  return severityMap[value?.toLowerCase() ?? ""] ?? "Unknown";
}

function mapIncidentCategory(value: string): IncidentType {
  if (value === "Critical" || value === "Non-Critical") {
    return value;
  }

  return "UNKNOWN INCIDENT";
}

function mapIncident(item: ApiIncident): Incident {
  return {
    id: item.incident_id,
    title: item.summary,
    device: item.affected_device ?? "Unknown device",
    severity: mapSeverity(item.severity),
    status: item.status,
    description: item.evidence ?? "No diagnostic evidence available.",
    detected: formatBackendDate(item.created_at),
    updatedAt: formatBackendDate(item.updated_at ?? item.created_at),
    category: item.alert_type ?? "General",
    incidentType: mapIncidentCategory(item.incident_category),
    riskLevel: item.risk_level ?? "UNKNOWN",
    approvalType: item.approval_type,
    approvalRequired: item.approval_type === "HUMAN_APPROVAL_REQUIRED",
    automationAllowed: item.automatic_execution_enabled === true,
    recommendedAction:
      item.recommended_action ?? "Human investigation is required.",
    runbookId: item.proposed_runbook,
    repeatCount: item.repeat_count ?? 1,
    decision: item.decision ?? null,
    decisionReason: item.decision_reason ?? null,
    result: item.result ?? null,
    emergencyRecovery: item.emergency_recovery ?? null,
  };
}

const severityFilters: Array<"All" | Severity> = [
  "All",
  "Critical",
  "High",
  "Medium",
  "Low",
  "Warning",
  "Unknown",
];

const typeFilters: Array<"All" | IncidentType> = [
  "All",
  "Critical",
  "Non-Critical",
  "UNKNOWN INCIDENT",
];

function Incidents({
  accessToken,
  userRole,
  onUnauthorized,
  onNavigateToApprovals,
  onDataChanged,
}: IncidentsProps) {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(
    null
  );
  const [incidentHistory, setIncidentHistory] = useState<
    IncidentHistoryEvent[]
  >([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Workflow action states
  const [runbookInput, setRunbookInput] = useState("");
  const [outcomeExplanation, setOutcomeExplanation] = useState("");
  const [outcomePassed, setOutcomePassed] = useState(true);
  const [workflowLoading, setWorkflowLoading] = useState(false);
  const [workflowError, setWorkflowError] = useState("");
  const [workflowSuccess, setWorkflowSuccess] = useState("");
  const [createdApprovalId, setCreatedApprovalId] = useState<number | null>(
    null
  );
  const [labScenarios, setLabScenarios] = useState<LabScenario[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState("");
  const [triggeringScenario, setTriggeringScenario] = useState(false);
  const [scenarioNotice, setScenarioNotice] = useState("");
  const [scenarioError, setScenarioError] = useState("");
  const [aiDiagnosis, setAiDiagnosis] = useState<AiDiagnosisResult | null>(
    null
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  const canRequestApproval =
    userRole === "NETWORK_ADMINISTRATOR" || userRole === "SUPER_ADMIN";

  const fetchIncidentsData = useCallback(async () => {
    const [incData, scenarioData] = await Promise.all([
      apiRequest<unknown>("/incidents/", accessToken, {}, onUnauthorized),
      apiRequest<unknown>(
        "/alerts/lab-scenarios",
        accessToken,
        {},
        onUnauthorized
      ),
    ]);
    return {
      incidents: normalizeList<ApiIncident>(incData).map(mapIncident),
      scenarios: normalizeList<LabScenario>(scenarioData),
    };
  }, [accessToken, onUnauthorized]);

  const loadIncidents = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError("");
      const { incidents: mapped, scenarios } = await fetchIncidentsData();
      setIncidents(mapped);
      setLabScenarios(scenarios);
      setSelectedScenarioId((prev) => prev || scenarios[0]?.scenario_id || "");
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to connect to the NerveNet backend."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchIncidentsData]);

  useEffect(() => {
    let active = true;
    fetchIncidentsData()
      .then(({ incidents: mapped, scenarios }) => {
        if (!active) return;
        setIncidents(mapped);
        setLabScenarios(scenarios);
        setSelectedScenarioId((prev) => prev || scenarios[0]?.scenario_id || "");
        setLoadError("");
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to connect to the NerveNet backend."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchIncidentsData]);

  const handleTriggerLabScenario = async () => {
    if (!selectedScenarioId || triggeringScenario) return;
    setTriggeringScenario(true);
    setScenarioError("");
    setScenarioNotice("");
    try {
      const res = await apiRequest<{
        message: string;
        incident_id: string;
        incident_category: string;
        proposed_runbook: string | null;
        repeat_count: number;
      }>(
        `/alerts/lab-scenarios/${encodeURIComponent(selectedScenarioId)}/trigger`,
        accessToken,
        { method: "POST" },
        onUnauthorized
      );
      setScenarioNotice(
        `${res.incident_id} (${res.incident_category}, repeat #${res.repeat_count}, runbook: ${res.proposed_runbook ?? "none"}) — ${res.message}`
      );
      await loadIncidents();
      onDataChanged?.();
    } catch (error) {
      setScenarioError(
        error instanceof Error
          ? error.message
          : "Unable to trigger Network-Lab scenario."
      );
    } finally {
      setTriggeringScenario(false);
    }
  };

  const openIncidentDetails = async (incident: Incident) => {
    setSelectedIncident(incident);
    setRunbookInput(incident.runbookId ?? "link_down_repair");
    setOutcomeExplanation("");
    setOutcomePassed(true);
    setWorkflowError("");
    setWorkflowSuccess("");
    setCreatedApprovalId(null);
    setAiDiagnosis(null);
    setAiError("");
    setDetailLoading(true);

    try {
      const detail = await apiRequest<ApiIncident>(
        `/incidents/${encodeURIComponent(incident.id)}`,
        accessToken,
        {},
        onUnauthorized
      );
      setSelectedIncident(mapIncident(detail));
      setRunbookInput(detail.proposed_runbook ?? "link_down_repair");
      setIncidentHistory(detail.history ?? []);
    } catch (error) {
      setWorkflowError(
        error instanceof Error
          ? error.message
          : "Unable to load full incident details."
      );
      setIncidentHistory([]);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAnalyzeWithGemini = async () => {
    if (!selectedIncident || aiLoading) return;
    setAiLoading(true);
    setAiError("");
    try {
      const res = await apiRequest<AiDiagnosisResult>(
        `/incidents/${encodeURIComponent(selectedIncident.id)}/ai-analyze`,
        accessToken,
        { method: "POST" },
        onUnauthorized
      );
      setAiDiagnosis(res);
      const detail = await apiRequest<ApiIncident>(
        `/incidents/${encodeURIComponent(selectedIncident.id)}`,
        accessToken,
        {},
        onUnauthorized
      );
      setIncidentHistory(detail.history ?? []);
    } catch (error) {
      setAiError(
        error instanceof Error
          ? error.message
          : "Unable to run Gemini AI analysis."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleStartInvestigation = async () => {
    if (!selectedIncident || workflowLoading) return;

    setWorkflowLoading(true);
    setWorkflowError("");
    setWorkflowSuccess("");

    try {
      const result = await apiRequest<{ message: string; status: string }>(
        `/incidents/${encodeURIComponent(selectedIncident.id)}/investigate`,
        accessToken,
        { method: "POST" },
        onUnauthorized
      );

      setWorkflowSuccess(result.message);
      await loadIncidents();
      await openIncidentDetails({
        ...selectedIncident,
        status: result.status,
      });
      onDataChanged?.();
    } catch (error) {
      setWorkflowError(
        error instanceof Error
          ? error.message
          : "Unable to start investigation."
      );
    } finally {
      setWorkflowLoading(false);
    }
  };

  const handleRequestApproval = async () => {
    if (!selectedIncident || workflowLoading) return;
    if (!runbookInput.trim()) {
      setWorkflowError("Please specify a proposed runbook ID or action.");
      return;
    }

    setWorkflowLoading(true);
    setWorkflowError("");
    setWorkflowSuccess("");

    try {
      const result = await apiRequest<{
        message: string;
        approval_request_id: number;
        current_level: number;
        assigned_role: string;
        deadline: string;
      }>(
        `/incidents/${encodeURIComponent(
          selectedIncident.id
        )}/request-approval`,
        accessToken,
        {
          method: "POST",
          body: JSON.stringify({ proposed_runbook: runbookInput.trim() }),
        },
        onUnauthorized
      );

      setCreatedApprovalId(result.approval_request_id);
      setWorkflowSuccess(
        `${result.message} (Request #${result.approval_request_id}, Level ${result.current_level} assigned to ${result.assigned_role}).`
      );
      await loadIncidents();
      await openIncidentDetails(selectedIncident);
      onDataChanged?.();
    } catch (error) {
      setWorkflowError(
        error instanceof Error
          ? error.message
          : "Unable to create approval request."
      );
    } finally {
      setWorkflowLoading(false);
    }
  };

  const handleRunSafePolicyRunbook = async () => {
    if (!selectedIncident || !selectedIncident.runbookId || workflowLoading) {
      return;
    }

    setWorkflowLoading(true);
    setWorkflowError("");
    setWorkflowSuccess("");

    try {
      const result = await apiRequest<{
        message: string;
        incident_status: string;
        execution_mode: string;
      }>(
        `/runbooks/${encodeURIComponent(selectedIncident.runbookId)}/execute`,
        accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            incident_code: selectedIncident.id,
            confirm_simulation: true,
          }),
        },
        onUnauthorized
      );

      setWorkflowSuccess(
        `${result.message} (${result.execution_mode} · Status: ${result.incident_status}. Submit verification below to mark Resolved.)`
      );
      await loadIncidents();
      await openIncidentDetails({
        ...selectedIncident,
        status: result.incident_status,
      });
      onDataChanged?.();
    } catch (error) {
      setWorkflowError(
        error instanceof Error
          ? error.message
          : "Unable to execute safe policy runbook."
      );
    } finally {
      setWorkflowLoading(false);
    }
  };

  const handleReportOutcome = async () => {
    if (!selectedIncident || workflowLoading) return;
    if (!outcomeExplanation.trim()) {
      setWorkflowError("Please provide a verification explanation.");
      return;
    }

    setWorkflowLoading(true);
    setWorkflowError("");
    setWorkflowSuccess("");

    try {
      const result = await apiRequest<{
        message: string;
        status: string;
      }>(
        `/incidents/${encodeURIComponent(
          selectedIncident.id
        )}/execution-outcome`,
        accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            verification_passed: outcomePassed,
            explanation: outcomeExplanation.trim(),
          }),
        },
        onUnauthorized
      );

      setWorkflowSuccess(`${result.message} (Status: ${result.status})`);
      setOutcomeExplanation("");
      await loadIncidents();
      await openIncidentDetails(selectedIncident);
      onDataChanged?.();
    } catch (error) {
      setWorkflowError(
        error instanceof Error
          ? error.message
          : "Unable to report execution outcome."
      );
    } finally {
      setWorkflowLoading(false);
    }
  };

  const filteredIncidents = useMemo(() => {
    return incidents.filter((incident) => {
      const matchesSeverity =
        severityFilter === "All" || incident.severity === severityFilter;

      const matchesType =
        typeFilter === "All" || incident.incidentType === typeFilter;

      const searchContent =
        `${incident.id} ${incident.title} ${incident.device} ${incident.status} ${incident.incidentType} ${incident.category}`.toLowerCase();

      const matchesSearch = searchContent.includes(search.toLowerCase());

      return matchesSeverity && matchesType && matchesSearch;
    });
  }, [incidents, search, severityFilter, typeFilter]);

  const getStatusStyle = (status: string) => {
    if (status === "Resolved") return "text-emerald-300";
    if (
      status === "Waiting for approval" ||
      status === "Waiting for Approval"
    ) {
      return "text-[#E0B2A7]";
    }
    if (
      status === "Needs attention" ||
      status === "NEEDS_ATTENTION" ||
      status === "RECOVERY_FAILED" ||
      status === "Rejected"
    ) {
      return "text-red-300";
    }
    if (status === "Fixing") return "text-emerald-300";
    return "text-[#B5B5B0]";
  };

  const getIncidentTypeStyle = (type: IncidentType) => {
    if (type === "Critical") {
      return "bg-red-500/10 border-red-500/30 text-red-300";
    }
    if (type === "UNKNOWN INCIDENT") {
      return "bg-gray-500/10 border-gray-500/30 text-gray-300";
    }
    return "bg-emerald-500/10 border-emerald-500/30 text-emerald-300";
  };

  const criticalCount = incidents.filter(
    (item) => item.incidentType === "Critical"
  ).length;

  const nonCriticalCount = incidents.filter(
    (item) => item.incidentType === "Non-Critical"
  ).length;

  const unknownCount = incidents.filter(
    (item) => item.incidentType === "UNKNOWN INCIDENT"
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
              Monitor, classify and manage infrastructure incidents from the
              NerveNet database.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadIncidents()}
            disabled={loading}
            className="rounded-xl px-4 py-3 text-sm font-semibold bg-[#713A30]/50 border border-[#8B493B]/50 text-white hover:bg-[#713A30] disabled:opacity-50 self-start lg:self-auto"
          >
            {loading ? "Refreshing..." : "↻ Refresh Incidents"}
          </button>
        </div>
      </section>

      {/* NETWORK-LAB FAULT INGESTION (ADMIN / SUPER ADMIN) */}
      {canRequestApproval && labScenarios.length > 0 && (
        <section className="glass-card rounded-2xl p-4 sm:p-5 border border-[#8B493B]/35 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#C28A7C] font-semibold">
                Network-Lab Fault Pipeline
              </p>
              <p className="text-sm text-gray-300 mt-1">
                Ingest any of the 6 Network-Lab fault scenarios through the real
                Alertmanager webhook classifier & correlation engine.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
              <select
                aria-label="Select Network-Lab fault scenario"
                value={selectedScenarioId}
                onChange={(e) => setSelectedScenarioId(e.target.value)}
                className="glass-input px-3 py-2.5 rounded-xl text-sm bg-[#202224] min-w-[260px]"
              >
                {labScenarios.map((sc) => (
                  <option
                    key={sc.scenario_id}
                    value={sc.scenario_id}
                    className="bg-[#202224] text-white"
                  >
                    {sc.title} ({sc.device})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={triggeringScenario || !selectedScenarioId}
                onClick={() => void handleTriggerLabScenario()}
                className="px-4 py-2.5 rounded-xl bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-40 text-white text-sm font-semibold transition shrink-0"
              >
                {triggeringScenario ? "Ingesting..." : "Ingest Lab Alert"}
              </button>
            </div>
          </div>

          {scenarioError && (
            <p className="text-xs text-red-300">{scenarioError}</p>
          )}
          {scenarioNotice && (
            <p className="text-xs text-emerald-300">{scenarioNotice}</p>
          )}
        </section>
      )}

      {/* INCIDENT CATEGORY SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-5 border border-red-500/20"
        >
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm text-gray-400">Critical Incidents</p>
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
              <p className="text-sm text-gray-400">Non-Critical Incidents</p>
              <h2 className="text-3xl font-bold text-emerald-300 mt-3">
                {nonCriticalCount.toString().padStart(2, "0")}
              </h2>
              <p className="text-xs text-gray-500 mt-2">
                Eligible only under approved policies
              </p>
            </div>

            <span className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-xl">
              ✓
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16 }}
          className="glass-card rounded-2xl p-5 border border-gray-500/20"
        >
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm text-gray-400">Unknown Incidents</p>
              <h2 className="text-3xl font-bold text-gray-300 mt-3">
                {unknownCount.toString().padStart(2, "0")}
              </h2>
              <p className="text-xs text-gray-500 mt-2">
                Human investigation required
              </p>
            </div>

            <span className="w-12 h-12 rounded-xl bg-gray-500/10 border border-gray-500/20 flex items-center justify-center text-xl">
              ?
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
            value: incidents.filter((item) => item.status !== "Resolved")
              .length,
            icon: "⚠",
          },
          {
            label: "Resolved",
            value: incidents.filter((item) => item.status === "Resolved")
              .length,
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
              <p className="text-sm font-medium text-gray-400">{stat.label}</p>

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
            <h2 className="text-lg font-bold">Detected Incidents</h2>
            <p className="text-sm text-gray-400 mt-1">
              Review classified incidents and open details to investigate or
              request approval.
            </p>
          </div>

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search incidents, devices, or status..."
            aria-label="Search incidents or devices"
            className="glass-input w-full lg:w-80 px-4 py-3 rounded-xl text-sm outline-none"
          />
        </div>

        {/* INCIDENT TYPE FILTER */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Filter by classification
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

        {/* LOADING / ERROR / INCIDENT CARDS */}
        <div className="space-y-4">
          {loading && (
            <div className="text-center py-12 text-gray-300">
              Loading incidents from NerveNet...
            </div>
          )}

          {!loading && loadError && (
            <div
              className="text-center py-12 rounded-xl border border-red-500/20 bg-red-500/5"
              role="alert"
            >
              <p className="text-red-300 font-semibold">
                Unable to load incidents
              </p>

              <p className="text-sm text-gray-400 mt-2">{loadError}</p>

              <button
                type="button"
                onClick={() => void loadIncidents()}
                className="mt-4 text-sm underline text-red-200"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !loadError && (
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
                      delay: index * 0.03,
                    }}
                    className="bg-[#202224]/45 backdrop-blur-xl border border-white/[0.09] rounded-xl p-4 sm:p-5 hover:bg-[#36393A]/60 hover:border-white/[0.16] transition-all duration-300"
                  >
                    <div className="flex flex-col gap-4">
                      {/* INCIDENT TITLE AND BADGES */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500">
                            {incident.id} · {incident.device} · Risk:{" "}
                            {incident.riskLevel}
                          </p>

                          <h3 className="text-base sm:text-lg font-bold mt-2 text-[#F3F1ED] break-words">
                            {incident.title}
                          </h3>

                          <p className="text-sm text-gray-400 mt-2">
                            Alert type: {incident.category}
                            {incident.repeatCount > 1
                              ? ` · Repeated ${incident.repeatCount}x`
                              : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 self-start">
                          <SeverityBadge severity={incident.severity} />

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
                            AI Auto-Approval policy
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

                        {incident.runbookId && (
                          <span className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-[#E0B2A7]">
                            Runbook: {incident.runbookId}
                          </span>
                        )}
                      </div>

                      {/* STATUS AND ACTION */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                        <div>
                          <p className="text-xs text-gray-500">STATUS</p>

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
                            onClick={() => void openIncidentDetails(incident)}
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
          )}
        </div>
      </section>

      {/* SAFETY NOTICE */}
      <section className="glass-card rounded-xl p-5 flex gap-3">
        <span className="text-xl text-[#C28A7C]">🛡️</span>

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">Incident Safety</h3>

          <p className="text-sm text-gray-400 mt-1">
            Critical and unknown incidents always require human investigation
            and approval. Automatic repair is permitted only when an active
            Non-Critical policy explicitly allows it.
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
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto glass-modal rounded-2xl p-5 sm:p-7 text-white"
            >
              {/* MODAL HEADER */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-gray-400">
                    {selectedIncident.id} · Updated {selectedIncident.updatedAt}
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

              {/* RISK AND RUNBOOK */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">RISK LEVEL</p>
                  <p className="text-sm font-semibold mt-2">
                    {selectedIncident.riskLevel}
                  </p>
                </div>

                <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">PROPOSED RUNBOOK</p>
                  <p className="text-sm font-semibold mt-2 break-all">
                    {selectedIncident.runbookId ?? "Not assigned"}
                  </p>
                </div>
              </div>

              {/* TECHNICAL EVIDENCE */}
              <div className="mt-6">
                <p className="text-xs text-gray-400 uppercase tracking-wider">
                  Technical Evidence
                </p>

                <p className="text-sm text-gray-200 mt-2 leading-relaxed whitespace-pre-wrap">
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
                  incidentType={selectedIncident.incidentType}
                  recommendedAction={selectedIncident.recommendedAction}
                  runbookId={selectedIncident.runbookId}
                />
              </div>

              {/* APPROVAL AND AUTOMATION POLICY */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">HUMAN APPROVAL</p>
                  <p className="text-sm font-semibold mt-2">
                    {selectedIncident.approvalRequired
                      ? "Mandatory (HUMAN_APPROVAL_REQUIRED)"
                      : "AI Auto-Approval eligible"}
                  </p>
                </div>

                <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">AUTOMATIC REPAIR</p>
                  <p className="text-sm font-semibold mt-2">
                    {selectedIncident.automationAllowed
                      ? "Allowed by incident policy; runbook checks still apply"
                      : "Disabled"}
                  </p>
                </div>
              </div>

              {/* DEVICE AND STATUS */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
                <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">Affected Device</p>
                  <p className="font-semibold mt-2 break-all">
                    {selectedIncident.device}
                  </p>
                </div>

                <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">Current Status</p>
                  <p
                    className={`font-semibold mt-2 ${getStatusStyle(
                      selectedIncident.status
                    )}`}
                  >
                    {selectedIncident.status}
                  </p>
                </div>

                <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400">Repeat Count</p>
                  <p className="font-semibold mt-2">
                    {selectedIncident.repeatCount}
                  </p>
                </div>
              </div>

              {/* DECISION / RESULT IF PRESENT */}
              {(selectedIncident.decision || selectedIncident.result) && (
                <div className="mt-5 bg-white/[0.04] border border-white/[0.08] rounded-xl p-4 space-y-2">
                  {selectedIncident.decision && (
                    <p className="text-sm">
                      <span className="text-gray-400">Decision: </span>
                      <span className="font-semibold text-[#E0B2A7]">
                        {selectedIncident.decision}
                      </span>
                      {selectedIncident.decisionReason
                        ? ` — ${selectedIncident.decisionReason}`
                        : ""}
                    </p>
                  )}
                  {selectedIncident.result && (
                    <p className="text-sm text-gray-300">
                      <span className="text-gray-400">Outcome: </span>
                      {selectedIncident.result}
                    </p>
                  )}
                </div>
              )}

              {/* RECOMMENDED ACTION */}
              <div className="bg-[#713A30]/15 border border-[#8B493B]/35 rounded-xl p-4 mt-5">
                <p className="text-sm font-semibold">Recommended next step</p>
                <p className="text-sm text-gray-300 mt-2">
                  {selectedIncident.recommendedAction}
                </p>
              </div>

              {/* GEMINI AI DIAGNOSIS */}
              <div className="mt-5 rounded-xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-wider font-semibold text-[#C28A7C]">
                      Gemini AI Incident Diagnosis
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Advisory diagnosis (human approval & KB safety rules still apply)
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleAnalyzeWithGemini()}
                    className="px-3.5 py-2 rounded-lg bg-[#713A30] hover:bg-[#8B493B] border border-[#8B493B] text-xs font-semibold text-white disabled:opacity-50 transition"
                  >
                    {aiLoading ? "Analyzing..." : "Analyze with Gemini AI"}
                  </button>
                </div>

                {aiError && (
                  <p className="text-xs text-red-300 bg-red-950/30 border border-red-500/30 rounded-lg p-2.5">
                    {aiError}
                  </p>
                )}

                {aiDiagnosis && (
                  <div className="space-y-2 text-xs border-t border-white/10 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold border ${
                          aiDiagnosis.used_gemini
                            ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                            : "bg-amber-500/15 border-amber-500/35 text-amber-200"
                        }`}
                      >
                        {aiDiagnosis.provider} ({aiDiagnosis.model})
                      </span>
                      <span className="text-gray-400">
                        Confidence: {aiDiagnosis.confidence}
                      </span>
                    </div>
                    <p className="text-gray-200">
                      <strong className="text-white">Root Cause: </strong>
                      {aiDiagnosis.root_cause}
                    </p>
                    <p className="text-gray-200">
                      <strong className="text-white">Recommendation: </strong>
                      {aiDiagnosis.recommended_action}
                    </p>
                    <p className="text-gray-300">
                      <strong className="text-white">Safety Policy: </strong>
                      {aiDiagnosis.safety_assessment}
                    </p>
                    {aiDiagnosis.fallback_reason && (
                      <p className="text-amber-300/90">
                        {aiDiagnosis.fallback_reason}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* AUTONOMOUS EMERGENCY RECOVERY */}
              {selectedIncident.emergencyRecovery && (
                <div
                  className={`mt-5 rounded-xl border p-4 space-y-2 ${
                    selectedIncident.emergencyRecovery.recovery_status ===
                    "RESOLVED"
                      ? "bg-emerald-950/25 border-emerald-500/35"
                      : "bg-red-950/25 border-red-500/35"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs uppercase tracking-wider font-semibold text-[#E0B2A7]">
                      Autonomous Emergency Recovery
                    </p>
                    <span className="text-xs font-bold text-white">
                      {selectedIncident.emergencyRecovery.recovery_status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-200">
                    {selectedIncident.emergencyRecovery.ai_analysis}
                  </p>
                  <p className="text-xs text-gray-300">
                    Procedure:{" "}
                    <span className="text-white font-semibold">
                      {selectedIncident.emergencyRecovery.kb_procedure_code ??
                        "Blocked — No safe pre-approved KB procedure"}
                    </span>
                  </p>
                  {selectedIncident.emergencyRecovery.verification_details && (
                    <p className="text-xs text-gray-300">
                      {selectedIncident.emergencyRecovery.verification_details}
                    </p>
                  )}
                </div>
              )}

              {/* WORKFLOW ACTIONS */}
              <div className="mt-6 bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4 space-y-4">
                <p className="text-xs text-gray-400 uppercase tracking-wider">
                  Workflow Actions
                </p>

                {workflowError && (
                  <div className="rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-300">
                    {workflowError}
                  </div>
                )}

                {workflowSuccess && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 text-sm text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <span>{workflowSuccess}</span>
                    {createdApprovalId && onNavigateToApprovals && (
                      <button
                        type="button"
                        onClick={() => onNavigateToApprovals(createdApprovalId)}
                        className="text-xs px-3 py-1.5 rounded-lg bg-[#713A30] text-white font-semibold"
                      >
                        Open in Approval Center
                      </button>
                    )}
                  </div>
                )}

                {selectedIncident.status === "New" && (
                  <button
                    type="button"
                    disabled={workflowLoading}
                    onClick={() => void handleStartInvestigation()}
                    className="w-full rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 py-2.5 text-sm font-semibold transition disabled:opacity-50"
                  >
                    {workflowLoading
                      ? "Updating..."
                      : "Start Investigation"}
                  </button>
                )}

                {(selectedIncident.status === "New" ||
                  selectedIncident.status === "Investigating") &&
                  selectedIncident.approvalRequired && (
                    <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                      <p className="text-xs text-gray-400">
                        Request Multi-Level Human Approval (
                        {canRequestApproval
                          ? "Authorized for your role"
                          : "Requires NETWORK_ADMINISTRATOR or SUPER_ADMIN"}
                        )
                      </p>
                      {canRequestApproval && (
                        <>
                          <input
                            type="text"
                            value={runbookInput}
                            onChange={(e) => setRunbookInput(e.target.value)}
                            placeholder="Proposed runbook ID (e.g. link_down_repair)"
                            className="glass-input w-full px-3 py-2.5 rounded-xl text-sm"
                          />
                          <button
                            type="button"
                            disabled={workflowLoading || !runbookInput.trim()}
                            onClick={() => void handleRequestApproval()}
                            className="w-full rounded-xl bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-40 py-2.5 text-sm font-semibold transition"
                          >
                            {workflowLoading
                              ? "Submitting..."
                              : "Request Human Approval"}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                {(selectedIncident.status === "New" ||
                  selectedIncident.status === "Investigating") &&
                  !selectedIncident.approvalRequired && (
                    <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                      <p className="text-xs text-emerald-300">
                        No human approval required — this Non-Critical incident
                        is eligible for AI Auto-Approval policy execution.
                      </p>
                      {selectedIncident.automationAllowed &&
                      selectedIncident.runbookId ? (
                        <button
                          type="button"
                          disabled={workflowLoading}
                          onClick={() => void handleRunSafePolicyRunbook()}
                          className="w-full rounded-xl bg-emerald-800/70 hover:bg-emerald-700/80 border border-emerald-500/40 disabled:opacity-40 py-2.5 text-sm font-semibold text-white transition"
                        >
                          {workflowLoading
                            ? "Executing Safe Policy Runbook..."
                            : `Execute Safe Policy Runbook (${selectedIncident.runbookId})`}
                        </button>
                      ) : (
                        <p className="text-xs text-gray-400">
                          Automatic execution is currently disabled for this
                          incident policy.
                        </p>
                      )}
                    </div>
                  )}

                {selectedIncident.status === "Waiting for approval" && (
                  <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                    <p className="text-xs text-[#E0B2A7]">
                      This incident is waiting in the 4-level approval hierarchy for Accept / Reject decision. If all 4 levels time out, Autonomous Emergency Recovery will activate.
                    </p>
                    {onNavigateToApprovals && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIncident(null);
                          onNavigateToApprovals();
                        }}
                        className="w-full rounded-xl bg-[#713A30] hover:bg-[#8B493B] border border-[#8B493B] py-2.5 text-sm font-semibold text-white transition"
                      >
                        Go to Approvals (Accept / Reject)
                      </button>
                    )}
                  </div>
                )}

                {selectedIncident.status === "Fixing" && (
                  <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                    <p className="text-xs text-gray-400">
                      Post-Repair Verification (Authorized for the approving
                      role)
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setOutcomePassed(true)}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${
                          outcomePassed
                            ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-200"
                            : "bg-white/[0.04] border-white/10 text-gray-400"
                        }`}
                      >
                        Verification Passed (Resolve)
                      </button>
                      <button
                        type="button"
                        onClick={() => setOutcomePassed(false)}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${
                          !outcomePassed
                            ? "bg-red-500/20 border-red-500/40 text-red-200"
                            : "bg-white/[0.04] border-white/10 text-gray-400"
                        }`}
                      >
                        Verification Failed (Needs Attention)
                      </button>
                    </div>
                    <textarea
                      value={outcomeExplanation}
                      onChange={(e) => setOutcomeExplanation(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="Describe verification checks and observed outcome..."
                      className="w-full bg-[#202224]/70 border border-white/[0.12] rounded-xl p-3 text-sm text-white placeholder:text-gray-500 outline-none focus:border-[#C28A7C]"
                    />
                    <button
                      type="button"
                      disabled={workflowLoading || !outcomeExplanation.trim()}
                      onClick={() => void handleReportOutcome()}
                      className="w-full rounded-xl bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-40 py-2.5 text-sm font-semibold transition"
                    >
                      {workflowLoading
                        ? "Submitting..."
                        : "Submit Execution Verification Outcome"}
                    </button>
                  </div>
                )}
              </div>

              {/* INCIDENT HISTORY TIMELINE */}
              <div className="mt-6">
                <p className="text-xs text-gray-400 uppercase tracking-wider mb-3">
                  Incident Event History
                </p>

                {detailLoading ? (
                  <p className="text-xs text-gray-400">Loading history...</p>
                ) : incidentHistory.length > 0 ? (
                  <div className="space-y-2">
                    {incidentHistory.map((evt, idx) => (
                      <div
                        key={`${evt.event_type}-${idx}`}
                        className="rounded-xl bg-white/[0.035] border border-white/[0.07] p-3 text-xs"
                      >
                        <div className="flex justify-between gap-2 text-[#E0B2A7] font-semibold">
                          <span>{evt.event_type}</span>
                          <span className="text-gray-500 font-normal">
                            {formatBackendDate(evt.created_at)}
                          </span>
                        </div>
                        {evt.details && (
                          <p className="text-gray-300 mt-1">{evt.details}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">
                    No incident events recorded.
                  </p>
                )}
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
