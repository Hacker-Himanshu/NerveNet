
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Brain,
  ChevronDown,
  Lightbulb,
  ShieldCheck,
  UserRound,
} from "lucide-react";

interface ExplainSimplyProps {
  title: string;
  device: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  description: string;
}

function getExplanation(title: string, device: string) {
  const incident = title.toLowerCase();

  if (incident.includes("switch") || incident.includes("uplink")) {
    return {
      meaning:
        `A network device called ${device} is having trouble connecting to another part of the network.`,
      impact:
        "Devices or services that depend on this connection may lose network access.",
      nextStep:
        "Check the switch connection and review the network recovery runbook before taking action.",
    };
  }

  if (incident.includes("vpn") || incident.includes("tunnel")) {
    return {
      meaning:
        `The secure connection managed by ${device} is not working as expected.`,
      impact:
        "People connecting remotely may be unable to access internal systems.",
      nextStep:
        "Check the VPN tunnel health and review the VPN recovery runbook.",
    };
  }

  if (incident.includes("packet loss")) {
    return {
      meaning:
        `Some data sent to or from ${device} is not reaching its destination.`,
      impact:
        "Network activity may become slow, unstable or unreliable.",
      nextStep:
        "Run connectivity checks and investigate the network path for packet loss.",
    };
  }

  return {
    meaning:
      `The monitoring system detected an issue involving ${device}.`,
    impact:
      "The issue may affect the availability or performance of a connected service.",
    nextStep:
      "Review the incident details and select the appropriate validated runbook.",
  };
}

function getSeverityExplanation(severity: ExplainSimplyProps["severity"]) {
  const explanations = {
    Critical: "This issue needs urgent attention.",
    High: "This issue could significantly affect network services.",
    Medium: "This issue may affect performance but is not necessarily an emergency.",
    Low: "This issue has a relatively low immediate impact.",
  };

  return explanations[severity];
}

export default function ExplainSimply({
  title,
  device,
  severity,
  description,
}: ExplainSimplyProps) {
  const [expanded, setExpanded] = useState(true);

  const explanation = getExplanation(title, device);

  return (
    <section className="rounded-2xl border border-[#8B493B]/40 bg-[#8B493B]/10 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-3 p-4 sm:p-5 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-[#8B493B]/25 flex items-center justify-center">
            <Brain size={21} className="text-[#D99A88]" />
          </div>

          <div className="min-w-0">
            <h3 className="font-semibold text-white">
              Explain It Simply
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              Understand this incident without technical jargon
            </p>
          </div>
        </div>

        <ChevronDown
          size={19}
          className={`shrink-0 text-gray-400 transition-transform ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="px-4 sm:px-5 pb-5 space-y-4">
              <div className="border-t border-white/10 pt-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#D99A88]">
                  <Lightbulb size={16} />
                  What does this mean?
                </div>

                <p className="text-sm text-gray-200 mt-2 leading-relaxed">
                  {explanation.meaning}
                </p>
              </div>

              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <UserRound size={16} />
                  How could this affect people?
                </div>

                <p className="text-sm text-gray-300 mt-2 leading-relaxed">
                  {explanation.impact}
                </p>
              </div>

              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ShieldCheck size={16} />
                  What should happen next?
                </div>

                <p className="text-sm text-gray-300 mt-2 leading-relaxed">
                  {explanation.nextStep}
                </p>
              </div>

              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <p className="text-xs text-gray-400">
                  SEVERITY: {severity.toUpperCase()}
                </p>
                <p className="text-sm text-gray-200 mt-1">
                  {getSeverityExplanation(severity)}
                </p>
              </div>

              <p className="text-xs text-gray-500">
                Demo explanation based on predefined rules. Original incident:
                {" "}{description}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
