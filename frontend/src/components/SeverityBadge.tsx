import {
  AlertOctagon,
  AlertTriangle,
  Info,
  CheckCircle2,
} from "lucide-react";

export type Severity =
  | "Critical"
  | "High"
  | "Medium"
  | "Low"
  | "Warning"
  | "Unknown";

interface SeverityBadgeProps {
  severity: Severity;
  className?: string;
}

const severityConfig = {
  Critical: {
    label: "CRITICAL",
    icon: AlertOctagon,
    styles: "bg-red-900/30 text-red-300 border-red-400/30",
  },
  High: {
    label: "HIGH",
    icon: AlertTriangle,
    styles: "bg-orange-900/30 text-orange-300 border-orange-400/30",
  },
  Medium: {
    label: "MEDIUM",
    icon: Info,
    styles: "bg-yellow-900/30 text-yellow-300 border-yellow-400/30",
  },
  Low: {
    label: "LOW",
    icon: CheckCircle2,
    styles: "bg-green-900/30 text-green-300 border-green-400/30",
  },
  Warning: {
    label: "WARNING",
    icon: AlertTriangle,
    styles: "bg-yellow-900/30 text-yellow-300 border-yellow-400/30",
  },
  Unknown: {
    label: "UNKNOWN",
    icon: Info,
    styles: "bg-gray-800/40 text-gray-300 border-gray-400/30",
  },
};

export default function SeverityBadge({
  severity,
  className = "",
}: SeverityBadgeProps) {
  const config = severityConfig[severity];
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold tracking-wide ${config.styles} ${className}`}
    >
      <Icon size={13} strokeWidth={2.2} />
      {config.label}
    </span>
  );
}