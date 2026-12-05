import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  Play,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import {
  apiRequest,
  formatBackendDate,
  normalizeList,
  type RecoveryKnowledgeBaseItem,
  type UserRole,
} from "../lib/api";

type Runbook = {
  id: string;
  name: string;
  version: string;
  status: string;
  source: string;
  file_name: string | null;
  description: string;
  associated_incident_types: string[];
  incident_category: string;
  risk_level: string;
  safety_classification: "Safe" | "Restricted";
  approval_required: boolean;
  approval_required_for: string[];
  automatic_execution_allowed: boolean;
  human_verification_required: boolean;
  required_evidence: string[];
  prechecks: string[];
  steps: string[];
  verification_checks: string[];
  rollback_instructions: string;
  escalation_rules: string[];
  policy_validated: boolean;
  policy_validation_message: string;
  executor_mode: string;
  executor_note: string;
};

type RunbookExecutionRecord = {
  execution_id: number;
  runbook_id: string;
  runbook_name: string;
  incident_id: string | null;
  affected_device: string | null;
  executed_by: string;
  executed_role: string;
  execution_mode: string;
  execution_status: string;
  safety_checks_passed: boolean;
  verification_status: string;
  summary: string;
  details: string | null;
  created_at: string;
};

type IncidentOption = {
  incident_id: string;
  summary: string;
  affected_device: string | null;
  status: string;
  incident_category: string;
  approval_type: string;
  proposed_runbook: string | null;
};

type RunbooksProps = {
  accessToken: string;
  userRole: UserRole;
  onUnauthorized: () => void;
  onDataChanged?: () => void;
};

function Runbooks({
  accessToken,
  userRole,
  onUnauthorized,
  onDataChanged,
}: RunbooksProps) {
  const [runbooks, setRunbooks] = useState<Runbook[]>([]);
  const [knowledgeBase, setKnowledgeBase] = useState<
    RecoveryKnowledgeBaseItem[]
  >([]);
  const [executions, setExecutions] = useState<RunbookExecutionRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [activeSafetyFilter, setActiveSafetyFilter] = useState("All");

  const [selectedRunbook, setSelectedRunbook] = useState<Runbook | null>(null);
  const [selectedIncidentCode, setSelectedIncidentCode] = useState("");
  const [executing, setExecuting] = useState(false);
  const [executionError, setExecutionError] = useState("");
  const [executionResult, setExecutionResult] = useState<{
    message: string;
    details: string;
    execution_mode: string;
    incident_status: string;
  } | null>(null);

  const fetchRunbookSnapshot = useCallback(async () => {
    const [rbRes, kbRes, execRes, incRes] = await Promise.all([
      apiRequest<unknown>("/runbooks", accessToken, {}, onUnauthorized),
      apiRequest<unknown>(
        "/emergency-recovery/knowledge-base",
        accessToken,
        {},
        onUnauthorized
      ),
      apiRequest<unknown>(
        "/runbooks/executions",
        accessToken,
        {},
        onUnauthorized
      ),
      apiRequest<unknown>("/incidents/", accessToken, {}, onUnauthorized),
    ]);
    return {
      rbList: normalizeList<Runbook>(rbRes),
      kbList: normalizeList<RecoveryKnowledgeBaseItem>(kbRes),
      execList: normalizeList<RunbookExecutionRecord>(execRes),
      incList: normalizeList<IncidentOption>(incRes),
    };
  }, [accessToken, onUnauthorized]);

  const loadRunbookData = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const { rbList, kbList, execList, incList } =
        await fetchRunbookSnapshot();
      setRunbooks(rbList);
      setKnowledgeBase(kbList);
      setExecutions(execList);
      setIncidents(incList);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load runbooks from NerveNet."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchRunbookSnapshot]);

  useEffect(() => {
    let active = true;
    fetchRunbookSnapshot()
      .then(({ rbList, kbList, execList, incList }) => {
        if (!active) return;
        setRunbooks(rbList);
        setKnowledgeBase(kbList);
        setExecutions(execList);
        setIncidents(incList);
        setLoadError("");
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load runbooks from NerveNet."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchRunbookSnapshot]);

  const openRunbookModal = (runbook: Runbook) => {
    setSelectedRunbook(runbook);
    setExecutionError("");
    setExecutionResult(null);

    const matchingIncident =
      incidents.find(
        (inc) =>
          inc.status === "Fixing" &&
          (inc.proposed_runbook === runbook.id || !inc.proposed_runbook)
      ) ||
      incidents.find((inc) => inc.proposed_runbook === runbook.id) ||
      incidents[0];

    setSelectedIncidentCode(matchingIncident?.incident_id ?? "");
  };

  const closeDetails = () => {
    if (executing) return;
    setSelectedRunbook(null);
    setExecutionError("");
    setExecutionResult(null);
  };

  const handleExecuteRunbook = async () => {
    if (!selectedRunbook || !selectedIncidentCode || executing) return;

    setExecuting(true);
    setExecutionError("");
    setExecutionResult(null);

    try {
      const res = await apiRequest<{
        message: string;
        details: string;
        execution_mode: string;
        incident_status: string;
      }>(
        `/runbooks/${encodeURIComponent(selectedRunbook.id)}/execute`,
        accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            incident_code: selectedIncidentCode,
            confirm_simulation: true,
          }),
        },
        onUnauthorized
      );

      setExecutionResult(res);
      await loadRunbookData();
      onDataChanged?.();
    } catch (error) {
      setExecutionError(
        error instanceof Error
          ? error.message
          : "Runbook execution blocked by backend policy."
      );
    } finally {
      setExecuting(false);
    }
  };

  const filteredRunbooks = useMemo(() => {
    return runbooks.filter((runbook) => {
      const matchesSafety =
        activeSafetyFilter === "All" ||
        runbook.safety_classification === activeSafetyFilter;

      const searchContent =
        `${runbook.id} ${runbook.name} ${runbook.description} ${runbook.associated_incident_types.join(
          " "
        )}`.toLowerCase();

      const matchesSearch = searchContent.includes(search.toLowerCase());

      return matchesSafety && matchesSearch;
    });
  }, [runbooks, search, activeSafetyFilter]);

  const safeRunbooks = runbooks.filter(
    (item) => item.safety_classification === "Safe"
  ).length;

  const restrictedRunbooks = runbooks.filter(
    (item) => item.safety_classification !== "Safe"
  ).length;

  const getRiskStyle = (risk: string) => {
    const normalized = risk.toLowerCase();
    if (normalized.includes("high") || normalized.includes("critical")) {
      return "bg-red-500/10 text-red-300 border-red-500/30";
    }
    if (normalized.includes("medium") || normalized.includes("variable")) {
      return "bg-amber-500/10 text-amber-300 border-amber-500/30";
    }
    if (normalized.includes("low")) {
      return "bg-emerald-500/10 text-emerald-300 border-emerald-500/30";
    }
    return "bg-white/[0.06] text-gray-300 border-white/10";
  };

  const isRestricted = (runbook: Runbook) =>
    runbook.safety_classification !== "Safe";

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* PAGE HEADER */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#C28A7C] font-semibold mb-2">
            Operations / Automation
          </p>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F1ED]">
            Runbook Library
          </h1>

          <p className="text-sm sm:text-base text-gray-400 mt-2">
            Validated YAML workflows and rule-defined remediation policies from
            the NerveNet backend.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRunbookData()}
          disabled={loading}
          className="rounded-xl px-4 py-3 text-sm font-semibold bg-[#713A30]/50 border border-[#8B493B]/50 text-white hover:bg-[#713A30] disabled:opacity-50 inline-flex items-center gap-2 self-start lg:self-auto"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          {loading ? "Refreshing..." : "Refresh Runbooks"}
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

      {/* SAFETY SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-5 border border-white/[0.08]"
        >
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-400">Total Runbooks</p>
            <BookIcon />
          </div>

          <h2 className="text-3xl font-bold mt-4 text-white">
            {loading ? "—" : runbooks.length.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Loaded from YAML & incident rules
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="glass-card rounded-2xl p-5 border border-emerald-500/20"
        >
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-400">Safe Runbooks</p>
            <ShieldCheck className="text-emerald-300" size={22} />
          </div>

          <h2 className="text-3xl font-bold mt-4 text-emerald-300">
            {loading ? "—" : safeRunbooks.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Non-Critical auto-eligible policies
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16 }}
          className="glass-card rounded-2xl p-5 border border-red-500/20"
        >
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-400">Restricted Runbooks</p>
            <Lock className="text-red-300" size={22} />
          </div>

          <h2 className="text-3xl font-bold mt-4 text-red-300">
            {loading ? "—" : restrictedRunbooks.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Human approval required before execution
          </p>
        </motion.div>
      </section>

      {/* RUNBOOK LIBRARY */}
      <section className="glass-card text-[#F3F1ED] rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-bold">Available Runbooks</h2>
            <p className="text-sm text-gray-400 mt-1">
              Inspect safety policies, execution requirements, and execute
              authorized simulations.
            </p>
          </div>

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search runbooks or incident types..."
            aria-label="Search runbooks"
            className="glass-input w-full lg:w-80 px-4 py-3 rounded-xl text-sm outline-none"
          />
        </div>

        {/* SAFETY FILTER */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Safety classification
          </p>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {["All", "Safe", "Restricted"].map((filter) => (
              <button
                type="button"
                key={filter}
                onClick={() => setActiveSafetyFilter(filter)}
                aria-pressed={activeSafetyFilter === filter}
                className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition ${
                  activeSafetyFilter === filter
                    ? "bg-[#713A30]/80 border-[#8B493B] text-white"
                    : "bg-[#202224]/50 border-white/[0.08] text-gray-400 hover:bg-[#36393A]"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* RUNBOOK CARDS */}
        {loading ? (
          <div className="text-center py-12 text-gray-400">
            Loading runbooks from backend...
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <AnimatePresence mode="popLayout">
              {filteredRunbooks.length > 0 ? (
                filteredRunbooks.map((runbook, index) => (
                  <motion.article
                    key={runbook.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{
                      duration: 0.2,
                      delay: index * 0.04,
                    }}
                    className="bg-[#202224]/45 backdrop-blur-xl border border-white/[0.09] rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-5 hover:bg-[#36393A]/60 hover:border-white/[0.16] transition-all duration-300"
                  >
                    <div>
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-gray-500">
                            {runbook.id} · v{runbook.version} ·{" "}
                            {runbook.source === "yaml_runbook"
                              ? runbook.file_name
                              : "Incident Rule Policy"}
                          </p>

                          <h3 className="text-base sm:text-lg font-bold mt-2 text-[#F3F1ED]">
                            {runbook.name}
                          </h3>
                        </div>

                        <span
                          className={`self-start shrink-0 px-3 py-1 rounded-full border text-xs font-semibold uppercase ${getRiskStyle(
                            runbook.risk_level
                          )}`}
                        >
                          {runbook.risk_level} Risk
                        </span>
                      </div>

                      <p className="text-sm text-gray-300 mt-4 leading-relaxed">
                        {runbook.description}
                      </p>

                      {runbook.associated_incident_types.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-4">
                          {runbook.associated_incident_types.map((t) => (
                            <span
                              key={t}
                              className="text-[11px] px-2.5 py-1 rounded-md bg-white/[0.05] border border-white/[0.08] text-gray-300"
                            >
                              Fault: {t}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 mt-4">
                        {isRestricted(runbook) ? (
                          <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300">
                            <Lock size={13} />
                            Restricted · Approval required
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                            <ShieldCheck size={13} />
                            Safe · Policy allowlisted
                          </span>
                        )}

                        <span className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-200">
                          Simulated Executor Only
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-4 mt-4 text-xs text-gray-400">
                        <span>{runbook.steps.length} workflow steps</span>
                        <span>
                          {runbook.prechecks.length} prechecks ·{" "}
                          {runbook.verification_checks.length} verification checks
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openRunbookModal(runbook)}
                      className="w-full bg-[#713A30]/75 border border-[#8B493B]/50 text-white rounded-lg py-3 text-sm font-semibold hover:bg-[#713A30] transition"
                    >
                      Inspect & Execute →
                    </button>
                  </motion.article>
                ))
              ) : (
                <div className="col-span-full text-center py-12">
                  <p className="font-semibold">No runbooks found</p>
                  <p className="text-sm text-gray-400 mt-2">
                    Try a different search or filter.
                  </p>
                </div>
              )}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* RECOVERY KNOWLEDGE BASE (AUTONOMOUS EMERGENCY FALLBACK) */}
      <section className="glass-card rounded-2xl p-4 sm:p-6 text-[#F3F1ED]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg font-bold">
              Autonomous Emergency Recovery Knowledge Base
            </h2>
            <p className="text-sm text-gray-400 mt-1">
              Pre-approved procedures searched automatically if all 4 approval
              levels time out. Unsafe or unapproved procedures are blocked.
            </p>
          </div>
          <span className="text-xs text-gray-400">
            {knowledgeBase.length} KB entries
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {knowledgeBase.map((kb) => (
            <div
              key={kb.procedure_code}
              className="bg-[#202224]/50 border border-white/[0.08] rounded-xl p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#C28A7C] font-semibold">
                  {kb.procedure_code}
                </span>
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full border font-semibold ${
                    kb.eligible_for_autonomous_recovery
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-red-500/10 border-red-500/30 text-red-300"
                  }`}
                >
                  {kb.eligible_for_autonomous_recovery
                    ? "Safe · Tested · Pre-Approved"
                    : `Blocked (${kb.risk_classification})`}
                </span>
              </div>
              <h3 className="text-sm font-bold text-white">{kb.title}</h3>
              <p className="text-xs text-gray-300">{kb.description}</p>
              <p className="text-[11px] text-gray-400">
                Faults: {kb.incident_types.join(", ")}
              </p>
              <p className="text-[11px] text-gray-400">
                Verification: {kb.verification_checks}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* EXECUTION HISTORY */}
      <section className="glass-card rounded-2xl p-4 sm:p-6 text-[#F3F1ED]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg font-bold">Runbook Execution History</h2>
            <p className="text-sm text-gray-400 mt-1">
              Recorded backend execution attempts and verification status.
            </p>
          </div>
          <span className="text-xs text-gray-400">
            {executions.length} recorded run(s)
          </span>
        </div>

        {executions.length > 0 ? (
          <div className="space-y-3">
            {executions.map((exec) => (
              <div
                key={exec.execution_id}
                className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-gray-400">
                      EXEC-{exec.execution_id} · {exec.runbook_name} (
                      {exec.runbook_id}) ·{" "}
                      {exec.incident_id || "No incident"}
                    </p>
                    <p className="text-sm font-semibold text-white mt-1">
                      {exec.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-200">
                      {exec.execution_mode}
                    </span>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-200">
                      {exec.execution_status}
                    </span>
                  </div>
                </div>

                {exec.details && (
                  <p className="text-xs text-gray-400 mt-2">{exec.details}</p>
                )}

                <p className="text-xs text-gray-500 mt-2">
                  Executed by {exec.executed_by} ({exec.executed_role}) ·{" "}
                  {formatBackendDate(exec.created_at)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400 py-6 text-center">
            No runbook executions recorded yet.
          </p>
        )}
      </section>

      {/* SAFETY NOTICE */}
      <section className="glass-card rounded-xl p-5 flex gap-3">
        <ShieldCheck size={22} className="shrink-0 text-[#C28A7C]" />

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">
            Controlled Runbook Execution & Limitations
          </h3>

          <p className="text-sm text-gray-400 mt-1">
            Live SSH/Netmiko device remediation is not connected in this
            environment. Backend execution runs a policy-enforced{" "}
            <strong className="text-gray-200">SIMULATED_EXECUTION</strong>{" "}
            after verifying role authorization, human approval state, and global
            automation status. Incidents remain in{" "}
            <strong className="text-gray-200">Fixing</strong> until independent
            human verification is submitted.
          </p>
        </div>
      </section>

      {/* RUNBOOK DETAILS & EXECUTION MODAL */}
      <AnimatePresence>
        {selectedRunbook && (
          <motion.div
            className="fixed inset-0 z-[100] bg-[#202224]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDetails}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="runbook-modal-title"
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-3xl max-h-[90vh] overflow-y-auto glass-modal rounded-2xl p-5 sm:p-7 text-white"
            >
              {/* MODAL HEADER */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-gray-400">
                    {selectedRunbook.id} · v{selectedRunbook.version} ·{" "}
                    {selectedRunbook.policy_validated
                      ? "Policy Validated"
                      : "Policy Invalid"}
                  </p>

                  <h2
                    id="runbook-modal-title"
                    className="text-xl sm:text-2xl font-bold mt-2"
                  >
                    {selectedRunbook.name}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={closeDetails}
                  disabled={executing}
                  aria-label="Close runbook details"
                  className="w-9 h-9 shrink-0 rounded-lg bg-white/[0.07] border border-white/[0.08] hover:bg-white/[0.14] transition"
                >
                  ✕
                </button>
              </div>

              {/* RISK AND SAFETY */}
              <div className="flex flex-wrap gap-2 mt-5">
                <span
                  className={`px-3 py-1 rounded-full border text-xs font-semibold uppercase ${getRiskStyle(
                    selectedRunbook.risk_level
                  )}`}
                >
                  {selectedRunbook.risk_level} Risk
                </span>

                <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  {selectedRunbook.executor_mode}
                </span>

                {isRestricted(selectedRunbook) ? (
                  <span className="px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                    <Lock size={12} className="inline mr-1" />
                    Human approval required
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300">
                    <ShieldCheck size={12} className="inline mr-1" />
                    Low-risk allowlisted
                  </span>
                )}
              </div>

              {/* DESCRIPTION */}
              <div className="mt-6">
                <h3 className="font-semibold">Description</h3>
                <p className="text-sm text-gray-300 mt-2 leading-relaxed">
                  {selectedRunbook.description}
                </p>
              </div>

              {/* EXECUTION REQUIREMENTS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
                <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400 uppercase tracking-wider">
                    Required Evidence
                  </p>
                  <ul className="mt-2 space-y-1 text-sm text-gray-200">
                    {selectedRunbook.required_evidence.map((ev) => (
                      <li key={ev}>• {ev}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-gray-400 uppercase tracking-wider">
                    Safety Prechecks
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-gray-300">
                    {selectedRunbook.prechecks.map((chk) => (
                      <li key={chk}>• {chk}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* WORKFLOW STEPS */}
              <div className="mt-6">
                <h3 className="font-semibold mb-3">Workflow Steps</h3>
                <div className="space-y-2">
                  {selectedRunbook.steps.map((step, index) => (
                    <div
                      key={index}
                      className="flex gap-3 items-start rounded-xl p-3 border border-white/[0.07] bg-[#202224]/35"
                    >
                      <div className="w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold border bg-[#36393A] border-white/[0.08] text-gray-300">
                        {index + 1}
                      </div>
                      <p className="text-sm text-gray-200 leading-relaxed">
                        {step}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* ROLLBACK & VERIFICATION */}
              <div className="mt-6 bg-[#202224]/65 border border-white/[0.08] rounded-xl p-4 space-y-3">
                <div>
                  <p className="text-xs text-gray-400 uppercase tracking-wider">
                    Post-Repair Verification Checks
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-gray-300">
                    {selectedRunbook.verification_checks.map((v) => (
                      <li key={v}>• {v}</li>
                    ))}
                  </ul>
                </div>
                <div className="pt-3 border-t border-white/[0.06]">
                  <p className="text-xs text-gray-400 uppercase tracking-wider">
                    Rollback Policy
                  </p>
                  <p className="text-xs text-gray-300 mt-1">
                    {selectedRunbook.rollback_instructions}
                  </p>
                </div>
              </div>

              {/* BACKEND EXECUTION PANEL */}
              <div className="mt-6 bg-[#202224]/75 border border-[#8B493B]/35 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#C28A7C] uppercase tracking-wider font-semibold">
                      Backend Policy-Checked Execution (Simulated)
                    </p>
                    <h3 className="font-semibold mt-1">
                      Execute Against an Incident
                    </h3>
                  </div>
                  <span className="text-xs text-gray-400">
                    Role: {userRole}
                  </span>
                </div>

                <p className="text-xs text-gray-300 leading-relaxed">
                  {selectedRunbook.executor_note}
                </p>

                <div>
                  <label
                    htmlFor="runbook-incident-select"
                    className="text-xs text-gray-400 block mb-2"
                  >
                    Target Incident
                  </label>
                  <select
                    id="runbook-incident-select"
                    value={selectedIncidentCode}
                    onChange={(e) => setSelectedIncidentCode(e.target.value)}
                    className="glass-input w-full px-3 py-2.5 rounded-xl text-sm bg-[#202224]"
                  >
                    {incidents.length === 0 ? (
                      <option value="">No incidents available</option>
                    ) : (
                      incidents.map((inc) => (
                        <option
                          key={inc.incident_id}
                          value={inc.incident_id}
                          className="bg-[#202224] text-white"
                        >
                          {inc.incident_id} · {inc.status} ·{" "}
                          {inc.affected_device || "Unknown"} (
                          {inc.proposed_runbook || "No runbook"})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {executionError && (
                  <div
                    className="rounded-lg border border-red-500/30 bg-red-950/30 p-3 flex gap-2 items-start"
                    role="alert"
                  >
                    <AlertTriangle
                      size={16}
                      className="text-red-300 shrink-0 mt-0.5"
                    />
                    <p className="text-sm text-red-200">{executionError}</p>
                  </div>
                )}

                {executionResult && (
                  <div
                    className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-4 space-y-2"
                    role="status"
                  >
                    <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                      <CheckCircle2 size={17} />
                      {executionResult.execution_mode} Completed
                    </div>
                    <p className="text-sm text-gray-200">
                      {executionResult.message}
                    </p>
                    <p className="text-xs text-gray-300">
                      {executionResult.details}
                    </p>
                    <p className="text-xs text-amber-300">
                      Current incident status: {executionResult.incident_status}{" "}
                      (Independent verification required to resolve)
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={executing || !selectedIncidentCode}
                  onClick={() => void handleExecuteRunbook()}
                  className="w-full bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-40 text-white font-semibold rounded-xl py-3 transition flex items-center justify-center gap-2"
                >
                  <Play size={16} />
                  {executing
                    ? "Validating Policy & Executing Simulation..."
                    : "Execute Runbook Simulation via Backend"}
                </button>
              </div>

              <button
                type="button"
                onClick={closeDetails}
                disabled={executing}
                className="w-full mt-6 bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold rounded-xl py-3 transition"
              >
                Close Runbook
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BookIcon() {
  return <span className="text-xl text-[#C28A7C]">▤</span>;
}

export default Runbooks;
