import json
import os
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from backend.models import Incident


DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
_PROJECT_ROOT = Path(__file__).resolve().parents[2]
_ENV_CANDIDATES = (
    _PROJECT_ROOT / ".env",
    _PROJECT_ROOT / "backend" / ".env",
)


def _read_env_value(key: str) -> str | None:
    direct = os.getenv(key)
    if direct and direct.strip():
        return direct.strip()

    for env_path in _ENV_CANDIDATES:
        if not env_path.is_file():
            continue
        try:
            for raw_line in env_path.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                if k.strip() == key:
                    cleaned = v.strip().strip('"').strip("'")
                    if cleaned:
                        return cleaned
        except OSError:
            continue

    return None


def get_gemini_model() -> str:
    return _read_env_value("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL


def is_gemini_configured() -> bool:
    return bool(_read_env_value("GEMINI_API_KEY"))


def get_gemini_status() -> dict[str, Any]:
    configured = is_gemini_configured()
    return {
        "configured": configured,
        "model": get_gemini_model(),
        "provider": "Google Gemini API" if configured else "Local Rule & KB Engine",
    }


def _build_local_fallback(
    incident: Incident,
    kb_procedure_code: str | None = None,
    fallback_reason: str | None = None,
) -> dict[str, Any]:
    category = incident.incident_category or "UNKNOWN INCIDENT"
    approval_type = incident.approval_type or "HUMAN_APPROVAL_REQUIRED"
    device = incident.affected_device or "unknown device"

    if category == "UNKNOWN INCIDENT":
        safety = (
            "UNKNOWN INCIDENT: automated execution is blocked; mandatory human investigation "
            "and 4-level approval (or safety block during emergency recovery) apply."
        )
    elif approval_type == "HUMAN_APPROVAL_REQUIRED":
        safety = (
            "CRITICAL / HUMAN APPROVAL REQUIRED: cannot auto-execute without Accept decision "
            "or safe, pre-approved Recovery KB fallback after all 4 levels time out."
        )
    else:
        safety = (
            "NON-CRITICAL / AI AUTO-APPROVAL ELIGIBLE: may run validated safe policy runbook "
            "within safety limits."
        )

    return {
        "provider": "LOCAL_RULE_ENGINE",
        "model": "deterministic-rule-kb",
        "used_gemini": False,
        "root_cause": (
            f"Rule-based analysis of '{incident.alert_type or 'General'}' on {device}: "
            f"{incident.summary}"
        ),
        "recommended_action": (
            incident.recommended_action
            or (
                f"Review proposed runbook '{incident.proposed_runbook}' and diagnostic evidence before acting."
                if incident.proposed_runbook
                else "Inspect diagnostic evidence manually and assign a validated runbook."
            )
        ),
        "safety_assessment": safety,
        "kb_procedure_code": kb_procedure_code,
        "confidence": "Policy-Matched",
        "fallback_reason": fallback_reason,
    }


def analyze_incident_with_gemini(
    incident: Incident,
    kb_procedure_code: str | None = None,
    timeout_seconds: float = 5.0,
) -> dict[str, Any]:
    """
    Use Google Gemini REST API to diagnose an incident and recommend a safe next step.
    Never modifies incident state directly and always falls back safely if unavailable.
    """
    api_key = _read_env_value("GEMINI_API_KEY")
    model = get_gemini_model()

    if not api_key:
        return _build_local_fallback(
            incident,
            kb_procedure_code=kb_procedure_code,
            fallback_reason="GEMINI_API_KEY is not configured; using local Rule & KB engine.",
        )

    prompt = (
        "You are NerveNet's network incident AI analyst. Analyze the network incident below and respond "
        "ONLY with a valid JSON object having these exact keys: "
        '"root_cause", "recommended_action", "safety_assessment", "confidence".\n'
        "Rules:\n"
        "- Keep each value concise (1-2 sentences, plain text).\n"
        "- Never suggest destructive commands (wipe, format, delete database, factory reset).\n"
        "- Respect approval policy: Critical / UNKNOWN INCIDENT requires human Accept/Reject before execution.\n\n"
        f"Incident Code: {incident.incident_code}\n"
        f"Alert Type: {incident.alert_type}\n"
        f"Category: {incident.incident_category}\n"
        f"Risk Level: {incident.risk_level}\n"
        f"Approval Type: {incident.approval_type}\n"
        f"Affected Device: {incident.affected_device}\n"
        f"Severity: {incident.severity}\n"
        f"Proposed Runbook: {incident.proposed_runbook or 'None'}\n"
        f"Matched Recovery KB: {kb_procedure_code or 'None'}\n"
        f"Summary: {incident.summary}\n"
        f"Evidence: {(incident.evidence or '')[:1200]}\n"
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    body = json.dumps(
        {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 350,
                "responseMimeType": "application/json",
            },
        }
    ).encode("utf-8")

    req = Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )

    try:
        with urlopen(req, timeout=timeout_seconds) as resp:
            raw = json.loads(resp.read().decode("utf-8"))

        candidates = raw.get("candidates") or []
        parts = ((candidates[0].get("content") or {}).get("parts") or []) if candidates else []
        text = parts[0].get("text", "") if parts else ""
        parsed = json.loads(text)

        return {
            "provider": "GEMINI_API",
            "model": model,
            "used_gemini": True,
            "root_cause": str(parsed.get("root_cause") or incident.summary).strip(),
            "recommended_action": str(
                parsed.get("recommended_action")
                or incident.recommended_action
                or "Follow NerveNet approval workflow."
            ).strip(),
            "safety_assessment": str(
                parsed.get("safety_assessment")
                or f"Policy: {incident.approval_type}"
            ).strip(),
            "kb_procedure_code": kb_procedure_code,
            "confidence": str(parsed.get("confidence") or "High").strip(),
            "fallback_reason": None,
        }
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, KeyError, IndexError, ValueError) as exc:
        return _build_local_fallback(
            incident,
            kb_procedure_code=kb_procedure_code,
            fallback_reason=f"Gemini API unavailable ({type(exc).__name__}); using local Rule & KB fallback.",
        )
