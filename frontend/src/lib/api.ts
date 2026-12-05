export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

export type UserRole =
  | "NETWORK_OPERATOR"
  | "SENIOR_NETWORK_ENGINEER"
  | "NETWORK_ADMINISTRATOR"
  | "SUPER_ADMIN"
  | string;

export type LoginResponse = {
  message: string;
  access_token: string;
  token_type: string;
  expires_in: number;
  user: {
    username: string;
    role: UserRole;
  };
};

export type NotificationItem = {
  notification_id: number;
  approval_request_id: number;
  approval_status?: string;
  current_level?: number;
  assigned_role?: string;
  deadline?: string;
  incident_id?: string;
  notification_type: string;
  recipient_role: string;
  message: string;
  is_read: boolean;
  created_at: string;
};

export type AutomationStatus = {
  is_paused: boolean;
  pause_reason: string | null;
  updated_by: string | null;
  updated_at: string | null;
};

export type EmergencyRecoveryInfo = {
  recovery_id: number;
  approval_request_id: number;
  incident_id: string;
  trigger_reason: string;
  ai_analysis: string;
  kb_procedure_code: string | null;
  kb_procedure_name: string | null;
  is_safe_preapproved: boolean;
  recovery_status: "RESOLVED" | "RECOVERY_FAILED" | "BLOCKED_NEEDS_ATTENTION" | string;
  execution_mode: string;
  execution_details: string | null;
  verification_passed: boolean | null;
  verification_details: string | null;
  emergency_notified: boolean;
  created_at: string;
};

export type RecoveryKnowledgeBaseItem = {
  id: number;
  procedure_code: string;
  title: string;
  incident_types: string[];
  runbook_id: string | null;
  description: string;
  recovery_steps: string;
  verification_checks: string;
  risk_classification: string;
  is_safe: boolean;
  is_tested: boolean;
  is_pre_approved: boolean;
  eligible_for_autonomous_recovery: boolean;
};

export class UnauthorizedError extends Error {
  constructor(message = "Your login session has expired. Please sign in again.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

/**
 * Parse naive UTC ISO strings from FastAPI/SQLite as UTC rather than local time.
 */
export function parseBackendDate(value: string | null | undefined): Date | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const hasTimezone =
    /Z$/i.test(trimmed) || /[+-]\d{2}:?\d{2}$/.test(trimmed);

  const normalized = hasTimezone
    ? trimmed
    : `${trimmed.replace(" ", "T")}Z`;

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }

  return parsed;
}

export function formatBackendDate(value: string | null | undefined): string {
  const date = parseBackendDate(value);
  if (!date) return "Not available";

  return date.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export async function apiRequest<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {},
  onUnauthorized?: () => void
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new UnauthorizedError(
      "Your login session has expired or is invalid. Please sign in again."
    );
  }

  const responseText = await response.text();
  let responseData: unknown = null;

  if (responseText) {
    try {
      responseData = JSON.parse(responseText);
    } catch {
      responseData = responseText;
    }
  }

  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;

    if (
      responseData &&
      typeof responseData === "object" &&
      "detail" in responseData
    ) {
      const detail = (responseData as { detail: unknown }).detail;
      if (typeof detail === "string") {
        message = detail;
      } else if (Array.isArray(detail)) {
        message = detail
          .map((item) =>
            item && typeof item === "object" && "msg" in item
              ? String((item as { msg: unknown }).msg)
              : JSON.stringify(item)
          )
          .join("; ");
      } else {
        message = String(detail);
      }
    } else if (typeof responseData === "string" && responseData) {
      message = responseData;
    }

    throw new Error(message);
  }

  return responseData as T;
}

export function normalizeList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];

  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    for (const key of ["items", "results", "data", "requests", "history"]) {
      if (Array.isArray(obj[key])) {
        return obj[key] as T[];
      }
    }
  }

  return [];
}
