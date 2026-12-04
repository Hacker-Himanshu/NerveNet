import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ShieldCheck,
  Lock,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Play,
} from "lucide-react";

type Runbook = {
  id: string;
  title: string;
  category: string;
  risk: "Low" | "Medium" | "High";
  description: string;
  trigger: string;
  steps: string[];
  estimatedTime: string;
};

type ExecutionStatus =
  | "idle"
  | "running"
  | "waiting"
  | "complete"
  | "rejected";

type StepStatus = "pending" | "completed";

const runbooks: Runbook[] = [
  {
    id: "RB-001",
    title: "Switch Connectivity Recovery",
    category: "Network",
    risk: "Medium",
    description:
      "Investigate switch uplink connectivity problems and identify possible network failures.",
    trigger:
      "Triggered when a network switch uplink becomes unreachable.",
    steps: [
      "Identify the affected switch.",
      "Check interface and uplink status.",
      "Inspect connectivity and interface error counters.",
      "Request human approval before a corrective action.",
      "Generate a diagnostic report.",
      "Verify connectivity after any approved corrective action.",
    ],
    estimatedTime: "3–5 minutes",
  },
  {
    id: "RB-002",
    title: "VPN Tunnel Recovery",
    category: "Connectivity",
    risk: "High",
    description:
      "Investigate VPN tunnel failures and guide recovery through controlled actions.",
    trigger:
      "Triggered when a VPN tunnel health check fails.",
    steps: [
      "Identify the affected VPN gateway.",
      "Check tunnel connectivity status.",
      "Inspect available connection diagnostics.",
      "Request human approval before a restart action.",
      "Verify tunnel connectivity after the approved action.",
    ],
    estimatedTime: "5–8 minutes",
  },
  {
    id: "RB-003",
    title: "Endpoint Packet Loss Investigation",
    category: "Diagnostics",
    risk: "Low",
    description:
      "Investigate packet loss and check the connectivity of affected endpoints.",
    trigger:
      "Triggered when monitoring detects packet loss on an endpoint.",
    steps: [
      "Identify the affected endpoint.",
      "Run a predefined connectivity test.",
      "Inspect packet loss and response statistics.",
      "Compare results with the expected baseline.",
      "Generate a diagnostic summary.",
    ],
    estimatedTime: "2–4 minutes",
  },
  {
    id: "RB-004",
    title: "Network Device Health Check",
    category: "Monitoring",
    risk: "Low",
    description:
      "Check the general health and availability of network infrastructure devices.",
    trigger:
      "Triggered during routine infrastructure health monitoring.",
    steps: [
      "Identify the target network device.",
      "Check device availability.",
      "Collect device health information.",
      "Inspect interface status.",
      "Generate a health report.",
    ],
    estimatedTime: "2–3 minutes",
  },
];

const categories = [
  "All",
  "Network",
  "Connectivity",
  "Diagnostics",
  "Monitoring",
];

function Runbooks() {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeSafetyFilter, setActiveSafetyFilter] = useState("All");

  const [selectedRunbook, setSelectedRunbook] =
    useState<Runbook | null>(null);

  const [executionStatus, setExecutionStatus] =
    useState<ExecutionStatus>("idle");

  const [stepStatuses, setStepStatuses] =
    useState<StepStatus[]>([]);

  const [currentStep, setCurrentStep] = useState(0);

  const filteredRunbooks = useMemo(() => {
    return runbooks.filter((runbook) => {
      const matchesCategory =
        activeCategory === "All" ||
        runbook.category === activeCategory;

      const safetyType =
        runbook.risk === "Low" ? "Safe" : "Restricted";

      const matchesSafety =
        activeSafetyFilter === "All" ||
        safetyType === activeSafetyFilter;

      const searchContent =
        `${runbook.id} ${runbook.title} ${runbook.description} ${runbook.category}`.toLowerCase();

      const matchesSearch = searchContent.includes(
        search.toLowerCase()
      );

      return (
        matchesCategory &&
        matchesSafety &&
        matchesSearch
      );
    });
  }, [search, activeCategory, activeSafetyFilter]);

  const safeRunbooks = runbooks.filter(
    (item) => item.risk === "Low"
  ).length;

  const restrictedRunbooks = runbooks.filter(
    (item) => item.risk !== "Low"
  ).length;

  const getRiskStyle = (risk: string) => {
    switch (risk) {
      case "High":
        return "bg-red-500/10 text-red-300 border-red-500/30";

      case "Medium":
        return "bg-amber-500/10 text-amber-300 border-amber-500/30";

      case "Low":
        return "bg-emerald-500/10 text-emerald-300 border-emerald-500/30";

      default:
        return "bg-white/[0.06] text-gray-300 border-white/10";
    }
  };

  const isRestricted = (runbook: Runbook) =>
    runbook.risk !== "Low";

  const resetExecution = () => {
    setExecutionStatus("idle");
    setStepStatuses([]);
    setCurrentStep(0);
  };

  const closeDetails = () => {
    setSelectedRunbook(null);
    resetExecution();
  };

  const startSimulation = () => {
    if (!selectedRunbook) return;

    setStepStatuses(
      selectedRunbook.steps.map(() => "pending")
    );

    setCurrentStep(0);
    setExecutionStatus("running");
  };

  const runNextStep = () => {
    if (!selectedRunbook) return;

    const step = selectedRunbook.steps[currentStep];

    if (!step) return;

    // Restricted workflows pause at approval checkpoints.
    if (step.toLowerCase().includes("approval")) {
      setExecutionStatus("waiting");
      return;
    }

    const updatedStatuses = [...stepStatuses];
    updatedStatuses[currentStep] = "completed";

    setStepStatuses(updatedStatuses);

    const nextStep = currentStep + 1;

    if (nextStep >= selectedRunbook.steps.length) {
      setExecutionStatus("complete");
    } else {
      setCurrentStep(nextStep);
    }
  };

  const approveAction = () => {
    if (!selectedRunbook || executionStatus !== "waiting") {
      return;
    }

    const updatedStatuses = [...stepStatuses];
    updatedStatuses[currentStep] = "completed";

    setStepStatuses(updatedStatuses);

    const nextStep = currentStep + 1;

    if (nextStep >= selectedRunbook.steps.length) {
      setExecutionStatus("complete");
    } else {
      setCurrentStep(nextStep);
      setExecutionStatus("running");
    }
  };

  const rejectAction = () => {
    if (executionStatus !== "waiting") return;

    setExecutionStatus("rejected");
  };

  const completedSteps = stepStatuses.filter(
    (status) => status === "completed"
  ).length;

  const progress =
    selectedRunbook && stepStatuses.length > 0
      ? (completedSteps / selectedRunbook.steps.length) * 100
      : 0;

  const getExecutionLabel = () => {
    switch (executionStatus) {
      case "running":
        return "Simulation in progress";

      case "waiting":
        return "Waiting for approval";

      case "complete":
        return "Simulation completed";

      case "rejected":
        return "Action rejected";

      default:
        return "Not started";
    }
  };

  const getExecutionStyle = () => {
    switch (executionStatus) {
      case "waiting":
        return "bg-amber-500/10 text-amber-300 border-amber-500/30";

      case "complete":
        return "bg-emerald-500/10 text-emerald-300 border-emerald-500/30";

      case "rejected":
        return "bg-red-500/10 text-red-300 border-red-500/30";

      case "running":
        return "bg-[#36393A]/80 text-[#C28A7C] border-[#8B493B]/35";

      default:
        return "bg-white/[0.06] text-gray-300 border-white/10";
    }
  };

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
            Explore predefined workflows for controlled incident resolution.
          </p>
        </div>

        <div className="glass-card rounded-xl px-4 py-3">
          <p className="text-xs text-gray-500 tracking-wider">
            AVAILABLE WORKFLOWS
          </p>

          <p className="text-xl font-bold mt-1 text-[#F3F1ED]">
            {runbooks.length.toString().padStart(2, "0")}
          </p>
        </div>
      </section>

      {/* SAFETY SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-5 border border-white/[0.08]"
        >
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-400">
              Total Runbooks
            </p>

            <BookIcon />
          </div>

          <h2 className="text-3xl font-bold mt-4 text-white">
            {runbooks.length.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Available workflows
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="glass-card rounded-2xl p-5 border border-emerald-500/20"
        >
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-400">
              Safe Runbooks
            </p>

            <ShieldCheck className="text-emerald-300" size={22} />
          </div>

          <h2 className="text-3xl font-bold mt-4 text-emerald-300">
            {safeRunbooks.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Low-risk diagnostic workflows
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16 }}
          className="glass-card rounded-2xl p-5 border border-red-500/20"
        >
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-400">
              Restricted Runbooks
            </p>

            <Lock className="text-red-300" size={22} />
          </div>

          <h2 className="text-3xl font-bold mt-4 text-red-300">
            {restrictedRunbooks.toString().padStart(2, "0")}
          </h2>

          <p className="text-xs text-gray-500 mt-2">
            Human approval required for sensitive actions
          </p>
        </motion.div>

      </section>

      {/* RUNBOOK LIBRARY */}
      <section className="glass-card text-[#F3F1ED] rounded-2xl p-4 sm:p-6">

        {/* SEARCH */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-bold">
              Available Workflows
            </h2>

            <p className="text-sm text-gray-400 mt-1">
              Select a runbook to inspect its workflow and safety policy.
            </p>
          </div>

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search runbooks..."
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

        {/* CATEGORY FILTER */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Categories
          </p>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {categories.map((category) => (
              <button
                type="button"
                key={category}
                onClick={() => setActiveCategory(category)}
                aria-pressed={activeCategory === category}
                className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition ${
                  activeCategory === category
                    ? "bg-[#713A30]/80 border-[#8B493B] text-white"
                    : "bg-[#202224]/50 border-white/[0.08] text-gray-400 hover:bg-[#36393A]"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {/* RUNBOOK CARDS */}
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
                          {runbook.id} · {runbook.category}
                        </p>

                        <h3 className="text-base sm:text-lg font-bold mt-2 text-[#F3F1ED]">
                          {runbook.title}
                        </h3>
                      </div>

                      <span
                        className={`self-start shrink-0 px-3 py-1 rounded-full border text-xs font-semibold ${getRiskStyle(
                          runbook.risk
                        )}`}
                      >
                        {runbook.risk} Risk
                      </span>
                    </div>

                    <p className="text-sm text-gray-300 mt-4 leading-relaxed">
                      {runbook.description}
                    </p>

                    <div className="flex flex-wrap gap-2 mt-4">
                      {isRestricted(runbook) ? (
                        <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300">
                          <Lock size={13} />
                          Restricted · Approval required
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                          <ShieldCheck size={13} />
                          Safe · Diagnostic workflow
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-4 mt-4 text-xs text-gray-400">
                      <span className="flex items-center gap-1">
                        <Clock size={13} />
                        {runbook.estimatedTime}
                      </span>

                      <span>
                        {runbook.steps.length} workflow steps
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      resetExecution();
                      setSelectedRunbook(runbook);
                    }}
                    className="w-full bg-[#713A30]/75 border border-[#8B493B]/50 text-white rounded-lg py-3 text-sm font-semibold hover:bg-[#713A30] transition"
                  >
                    View Runbook →
                  </button>
                </motion.article>
              ))
            ) : (
              <div className="col-span-full text-center py-12">
                <p className="font-semibold">
                  No runbooks found
                </p>

                <p className="text-sm text-gray-400 mt-2">
                  Try a different search or category.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setActiveCategory("All");
                    setActiveSafetyFilter("All");
                  }}
                  className="mt-4 text-sm text-[#C28A7C] hover:text-white transition"
                >
                  Clear filters
                </button>
              </div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* SAFETY NOTICE */}
      <section className="glass-card rounded-xl p-5 flex gap-3">
        <ShieldCheck
          size={22}
          className="shrink-0 text-[#C28A7C]"
        />

        <div>
          <h3 className="font-semibold text-[#F3F1ED]">
            Controlled Runbook Execution
          </h3>

          <p className="text-sm text-gray-400 mt-1">
            Low-risk workflows are classified as safe diagnostic
            workflows. Medium- and high-risk workflows are restricted.
            Sensitive actions require human approval. This frontend
            simulator does not execute real network commands.
          </p>
        </div>
      </section>

      {/* RUNBOOK DETAILS MODAL */}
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
                    {selectedRunbook.id} · {selectedRunbook.category}
                  </p>

                  <h2
                    id="runbook-modal-title"
                    className="text-xl sm:text-2xl font-bold mt-2"
                  >
                    {selectedRunbook.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={closeDetails}
                  aria-label="Close runbook details"
                  className="w-9 h-9 shrink-0 rounded-lg bg-white/[0.07] border border-white/[0.08] hover:bg-white/[0.14] transition"
                >
                  ✕
                </button>
              </div>

              {/* RISK AND SAFETY */}
              <div className="flex flex-wrap gap-2 mt-5">
                <span
                  className={`px-3 py-1 rounded-full border text-xs font-semibold ${getRiskStyle(
                    selectedRunbook.risk
                  )}`}
                >
                  {selectedRunbook.risk} Risk
                </span>

                <span className="px-3 py-1 rounded-full bg-white/[0.07] border border-white/[0.08] text-xs text-gray-300">
                  <Clock size={12} className="inline mr-1" />
                  {selectedRunbook.estimatedTime}
                </span>

                {isRestricted(selectedRunbook) ? (
                  <span className="px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                    <Lock size={12} className="inline mr-1" />
                    Restricted workflow
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300">
                    <ShieldCheck size={12} className="inline mr-1" />
                    Safe diagnostic workflow
                  </span>
                )}
              </div>

              {/* DESCRIPTION */}
              <div className="mt-7">
                <h3 className="font-semibold">
                  Description
                </h3>

                <p className="text-sm text-gray-300 mt-2 leading-relaxed">
                  {selectedRunbook.description}
                </p>
              </div>

              {/* TRIGGER */}
              <div className="bg-[#202224]/65 border border-white/[0.08] backdrop-blur-xl rounded-xl p-4 mt-6">
                <p className="text-xs text-gray-400 uppercase tracking-wider">
                  Trigger condition
                </p>

                <p className="text-sm mt-2 text-gray-200">
                  {selectedRunbook.trigger}
                </p>
              </div>

              {/* SAFETY POLICY */}
              <div
                className={`rounded-xl p-4 mt-5 border ${
                  isRestricted(selectedRunbook)
                    ? "bg-red-500/5 border-red-500/20"
                    : "bg-emerald-500/5 border-emerald-500/20"
                }`}
              >
                <div className="flex gap-3 items-start">
                  {isRestricted(selectedRunbook) ? (
                    <Lock size={20} className="text-red-300 shrink-0" />
                  ) : (
                    <ShieldCheck
                      size={20}
                      className="text-emerald-300 shrink-0"
                    />
                  )}

                  <div>
                    <p className="font-semibold text-sm">
                      {isRestricted(selectedRunbook)
                        ? "Restricted Execution Policy"
                        : "Safe Diagnostic Policy"}
                    </p>

                    <p className="text-sm text-gray-300 mt-2 leading-relaxed">
                      {isRestricted(selectedRunbook)
                        ? "This workflow is restricted. Sensitive corrective actions must stop at an approval checkpoint. No sensitive action may continue without authorization."
                        : "This is a low-risk diagnostic workflow. It may collect and inspect information in the approved environment. This classification does not authorize arbitrary repairs or infrastructure changes."}
                    </p>
                  </div>
                </div>
              </div>

              {/* WORKFLOW STEPS */}
              <div className="mt-7">
                <h3 className="font-semibold mb-4">
                  Workflow Steps
                </h3>

                <div className="space-y-3">
                  {selectedRunbook.steps.map((step, index) => {
                    const status = stepStatuses[index] ?? "pending";

                    const isCurrent =
                      executionStatus !== "idle" &&
                      executionStatus !== "complete" &&
                      executionStatus !== "rejected" &&
                      index === currentStep;

                    return (
                      <div
                        key={index}
                        className={`flex gap-3 items-start rounded-xl p-3 border transition-colors ${
                          isCurrent
                            ? "border-[#8B493B]/60 bg-[#713A30]/15"
                            : "border-white/[0.07] bg-[#202224]/25"
                        }`}
                      >
                        <div
                          className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold border ${
                            status === "completed"
                              ? "bg-[#713A30] border-[#8B493B] text-white"
                              : isCurrent
                              ? "bg-[#713A30]/70 border-[#8B493B] text-white"
                              : "bg-[#36393A] border-white/[0.08] text-gray-300"
                          }`}
                        >
                          {status === "completed" ? "✓" : index + 1}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-200 leading-relaxed">
                            {step}
                          </p>

                          {status === "completed" && (
                            <p className="text-xs text-[#C28A7C] mt-2">
                              Completed in simulation
                            </p>
                          )}

                          {isCurrent && executionStatus === "waiting" && (
                            <p className="text-xs text-amber-300 mt-2">
                              Human approval required
                            </p>
                          )}

                          {isCurrent && executionStatus === "running" && (
                            <p className="text-xs text-[#C28A7C] mt-2">
                              Ready for next simulated step
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* EXECUTION SIMULATOR */}
              <div className="mt-8 bg-[#202224]/65 backdrop-blur-xl border border-white/[0.09] rounded-xl p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider">
                      Runbook Execution Simulator
                    </p>

                    <h3 className="font-semibold mt-1">
                      Execution Control
                    </h3>
                  </div>

                  <span
                    className={`self-start px-3 py-1 rounded-full border text-xs font-semibold ${getExecutionStyle()}`}
                  >
                    {getExecutionLabel()}
                  </span>
                </div>

                {/* PROGRESS */}
                {executionStatus !== "idle" && (
                  <div className="mt-5">
                    <div className="flex justify-between text-xs text-gray-400 mb-2">
                      <span>Workflow progress</span>

                      <span>
                        {completedSteps}/{selectedRunbook.steps.length} steps
                      </span>
                    </div>

                    <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full bg-[#8B493B] rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 0.3 }}
                      />
                    </div>
                  </div>
                )}

                {/* IDLE */}
                {executionStatus === "idle" && (
                  <div className="mt-5">
                    <p className="text-sm text-gray-300 leading-relaxed">
                      Start a local simulation to walk through this runbook
                      one step at a time. No actual infrastructure changes
                      will be made.
                    </p>

                    <button
                      type="button"
                      onClick={startSimulation}
                      className="w-full mt-4 bg-[#713A30] hover:bg-[#8B493B] text-white font-semibold rounded-xl py-3 transition flex items-center justify-center gap-2"
                    >
                      <Play size={16} />
                      Start Execution Simulation
                    </button>
                  </div>
                )}

                {/* RUNNING */}
                {executionStatus === "running" && (
                  <div className="mt-5">
                    <p className="text-sm text-gray-400">
                      Next step:
                    </p>

                    <p className="text-sm font-medium mt-2 text-gray-200">
                      {selectedRunbook.steps[currentStep]}
                    </p>

                    <button
                      type="button"
                      onClick={runNextStep}
                      className="w-full mt-4 bg-[#713A30] hover:bg-[#8B493B] text-white font-semibold rounded-xl py-3 transition"
                    >
                      Complete Simulated Step →
                    </button>
                  </div>
                )}

                {/* APPROVAL CHECKPOINT */}
                {executionStatus === "waiting" && (
                  <div className="mt-5 border border-amber-500/30 bg-amber-500/5 rounded-xl p-4">
                    <div className="flex gap-3 items-start">
                      <AlertTriangle
                        size={22}
                        className="text-amber-300 shrink-0"
                      />

                      <div>
                        <h4 className="font-semibold text-amber-300">
                          Human Approval Required
                        </h4>

                        <p className="text-sm text-gray-300 mt-2 leading-relaxed">
                          This workflow has reached a sensitive action.
                          A human must approve it before the simulation
                          can continue.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                      <button
                        type="button"
                        onClick={approveAction}
                        className="bg-[#713A30] hover:bg-[#8B493B] border border-[#8B493B]/50 text-white font-semibold rounded-lg py-3 transition"
                      >
                        ✓ Approve Action
                      </button>

                      <button
                        type="button"
                        onClick={rejectAction}
                        className="bg-[#292B2D] hover:bg-[#36393A] border border-white/[0.12] text-white font-semibold rounded-lg py-3 transition"
                      >
                        ✕ Reject Action
                      </button>
                    </div>
                  </div>
                )}

                {/* COMPLETED */}
                {executionStatus === "complete" && (
                  <div className="mt-5 bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4">
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        size={20}
                        className="text-emerald-300"
                      />

                      <h4 className="font-semibold text-emerald-300">
                        Simulation Completed
                      </h4>
                    </div>

                    <p className="text-sm text-gray-300 mt-2">
                      All workflow steps have been completed in this
                      frontend demonstration. This does not confirm
                      that a real network issue has been repaired.
                    </p>

                    <button
                      type="button"
                      onClick={resetExecution}
                      className="w-full mt-4 bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.08] rounded-lg py-3 text-sm font-semibold transition"
                    >
                      Run Simulation Again
                    </button>
                  </div>
                )}

                {/* REJECTED */}
                {executionStatus === "rejected" && (
                  <div className="mt-5 bg-red-500/5 border border-red-500/20 rounded-xl p-4">
                    <div className="flex items-center gap-2">
                      <XCircle
                        size={20}
                        className="text-red-300"
                      />

                      <h4 className="font-semibold text-red-300">
                        Action Rejected
                      </h4>
                    </div>

                    <p className="text-sm text-gray-300 mt-2">
                      The approval checkpoint was rejected. The
                      simulation has stopped and no further steps
                      will be performed.
                    </p>

                    <button
                      type="button"
                      onClick={resetExecution}
                      className="w-full mt-4 bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.08] rounded-lg py-3 text-sm font-semibold transition"
                    >
                      Reset Simulation
                    </button>
                  </div>
                )}
              </div>

              {/* SAFETY */}
              <div className="bg-[#713A30]/15 border border-[#8B493B]/30 rounded-xl p-4 mt-6">
                <div className="flex gap-2">
                  <ShieldCheck className="text-[#C28A7C] shrink-0" />

                  <div>
                    <p className="text-sm font-semibold">
                      Execution Safety
                    </p>

                    <p className="text-sm text-gray-300 mt-2">
                      This simulator only changes local demonstration
                      state. It does not connect to network devices,
                      execute commands, restart services, or perform
                      real remediation. Sensitive actions are gated
                      behind a simulated human approval checkpoint.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDetails}
                className="w-full mt-6 bg-[#713A30] hover:bg-[#8B493B] text-white font-semibold rounded-xl py-3 transition"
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