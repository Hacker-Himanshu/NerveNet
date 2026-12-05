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
  severity:
    | "Critical"
    | "High"
    | "Medium"
    | "Low"
    | "Warning"
    | "Unknown";
  description: string;
  incidentType?: string;
  recommendedAction?: string;
  runbookId?: string | null;
}

function getExplanation(
  title: string,
  device: string,
  incidentType?: string,
  recommendedAction?: string,
  runbookId?: string | null
) {
  const incident = title.toLowerCase();

  if (incidentType === "UNKNOWN INCIDENT") {
    return {
      meaning: `NerveNet detected an unclassified alert involving ${device}. No active incident rule matched this alert type.`,
      impact:
        "Because this incident type is unknown, automated remediation is disabled to prevent unsafe changes.",
      nextStep:
        recommendedAction ||
        "Investigate the technical evidence manually and obtain human approval before taking action.",
    };
  }

  if (
    incident.includes("dns") ||
    incident.includes("name-resolution") ||
    incident.includes("port 53")
  ) {
    return {
      meaning: `The DNS service on ${device} is not resolving domain names, even though the network link is still up.`,
      impact:
        "Applications and users cannot look up hostnames or reach internal services by name.",
      nextStep:
        recommendedAction ||
        `Check port 53 reachability and review runbook ${runbookId ?? "dns_failure_recovery"}.`,
    };
  }

  if (
    incident.includes("incorrect ip") ||
    incident.includes("ip configuration") ||
    incident.includes("subnet")
  ) {
    return {
      meaning: `The network interface on ${device} has an IP address from the wrong subnet.`,
      impact:
        "Packets cannot reach the expected server or gateway because the device address does not match the network.",
      nextStep:
        recommendedAction ||
        `Verify the approved IP/subnet configuration and review runbook ${runbookId ?? "incorrect_ip_recovery"}.`,
    };
  }

  if (incident.includes("packet loss") || incident.includes("latency")) {
    return {
      meaning: `Network traffic passing through ${device} is experiencing high delay (latency) and dropped packets.`,
      impact:
        "Connected applications may become slow, unstable, or time out.",
      nextStep:
        recommendedAction ||
        `Inspect interface queueing rules (tc qdisc) and review runbook ${runbookId ?? "latency_packet_loss_recovery"}.`,
    };
  }

  if (
    incident.includes("upstream_unreachable") ||
    incident.includes("alert storm") ||
    incident.includes("edge nodes")
  ) {
    return {
      meaning: `Multiple downstream edge devices lost connectivity to the shared core switch (${device}), triggering an alert storm.`,
      impact:
        "All edge devices behind this core switch lose upstream access until the core link is restored.",
      nextStep:
        recommendedAction ||
        `Verify the single root cause on ${device} and request approval for ${runbookId ?? "core_switch_alert_storm_recovery"}.`,
    };
  }

  if (
    incident.includes("switch") ||
    incident.includes("uplink") ||
    incident.includes("link") ||
    incident.includes("disconnected")
  ) {
    return {
      meaning: `A network interface or link on ${device} is down or disconnected.`,
      impact:
        "Devices or services relying on this link may lose network access.",
      nextStep:
        recommendedAction ||
        `Inspect interface status and review runbook ${runbookId ?? "link_down_repair"} before requesting approval.`,
    };
  }

  if (incident.includes("vpn") || incident.includes("tunnel")) {
    return {
      meaning: `The encrypted VPN tunnel managed by ${device} is down or has a stale peer handshake.`,
      impact:
        "Remote users or connected sites cannot securely reach internal resources over the tunnel.",
      nextStep:
        recommendedAction ||
        `Inspect tunnel diagnostics and request approval for ${runbookId ?? "vpn_tunnel_recovery"}.`,
    };
  }

  return {
    meaning: `Monitoring reported an incident on ${device}: ${title}.`,
    impact:
      incidentType === "Critical"
        ? "Classified as Critical — service availability may be impacted and human authorization is required."
        : "Review the technical evidence and status to determine operational impact.",
    nextStep:
      recommendedAction ||
      `Review the evidence and assigned runbook (${runbookId ?? "none assigned"}).`,
  };
}

function getSeverityExplanation(severity: ExplainSimplyProps["severity"]) {
  const explanations: Record<ExplainSimplyProps["severity"], string> = {
    Critical: "This issue needs urgent attention.",
    High: "This issue could significantly affect network services.",
    Medium:
      "This issue may affect performance but is not necessarily an emergency.",
    Low: "This issue has a relatively low immediate impact.",
    Warning:
      "The monitoring system detected a potential issue that should be investigated.",
    Unknown:
      "The incident severity is not yet classified. Review the incident details before taking action.",
  };

  return explanations[severity];
}

export default function ExplainSimply({
  title,
  device,
  severity,
  description,
  incidentType,
  recommendedAction,
  runbookId,
}: ExplainSimplyProps) {
  const [expanded, setExpanded] = useState(true);

  const explanation = getExplanation(
    title,
    device,
    incidentType,
    recommendedAction,
    runbookId
  );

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
            <h3 className="font-semibold text-white">Explain It Simply</h3>
            <p className="text-xs text-gray-400 mt-1">
              Plain-language summary derived from incident classification & evidence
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
                  Operational Context
                </div>

                <p className="text-sm text-gray-300 mt-2 leading-relaxed">
                  {explanation.impact}
                </p>
              </div>

              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ShieldCheck size={16} />
                  Recommended Next Step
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
                Source evidence: {description}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
