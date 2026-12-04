from sqlalchemy.orm import Session

from backend.models import IncidentRule


def normalize_type(value: str) -> str:
    """Normalize incident names for matching."""
    return "".join(
        character.lower()
        for character in value
        if character.isalnum()
    )


def classify_incident(db: Session, alert_type: str) -> dict:
    """Classify an alert using active database rules."""

    rules = (
        db.query(IncidentRule)
        .filter(IncidentRule.is_active.is_(True))
        .all()
    )

    alert_key = normalize_type(alert_type)

    matched_rule = next(
        (
            rule for rule in rules
            if normalize_type(rule.incident_type) == alert_key
        ),
        None
    )

    # Unknown incidents always require human review.
    if matched_rule is None:
        return {
            "incident_category": "UNKNOWN INCIDENT",
            "risk_level": "UNKNOWN",
            "approval_type": "HUMAN_APPROVAL_REQUIRED",
            "recommended_action": (
                "Unknown incident. Human investigation and approval required."
            ),
            "runbook_id": None,
            "automatic_execution_enabled": False
        }

    category = matched_rule.incident_category
    approval_type = matched_rule.approval_type

    # Critical incidents must never be automatically executed.
    if category == "Critical":
        approval_type = "HUMAN_APPROVAL_REQUIRED"

    automatic_execution = (
        category == "Non-Critical"
        and approval_type == "AI_AUTO_APPROVAL"
        and matched_rule.automatic_execution_enabled
        and bool(matched_rule.runbook_id)
    )

    return {
        "incident_category": category,
        "risk_level": matched_rule.risk_level,
        "approval_type": approval_type,
        "recommended_action": matched_rule.recommended_action,
        "runbook_id": matched_rule.runbook_id,
        "automatic_execution_enabled": automatic_execution
    }