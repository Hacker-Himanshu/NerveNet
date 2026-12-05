from datetime import datetime
from uuid import uuid4
from hashlib import sha256

from sqlalchemy.orm import Session

from backend.models import Incident, IncidentHistory
from backend.services.approval_manager import create_approval_request
from backend.services.gemini_analyzer import (
    analyze_incident_with_gemini,
    is_gemini_configured,
)
from backend.services.incident_classifier import classify_incident


def create_or_update_incident(
    db: Session,
    alert_data: dict
):
    """Create, classify or update an incident."""

    now = datetime.utcnow()

    alert_name = alert_data["alert_name"]
    device = alert_data["affected_device"]
    alert_type = alert_data["alert_type"]
    alert_status = alert_data["status"]

    fingerprint = alert_data.get("fingerprint")

    if not fingerprint:
        fingerprint_source = f"{alert_name}:{device}:{alert_type}"
        fingerprint = sha256(
            fingerprint_source.encode("utf-8")
        ).hexdigest()

    if alert_status not in {"firing", "resolved"}:
        raise ValueError("Unsupported alert status")

    incident = (
        db.query(Incident)
        .filter(Incident.fingerprint == fingerprint)
        .filter(Incident.status != "Resolved")
        .first()
    )

    # Monitoring alert cleared: do not automatically resolve.
    if alert_status == "resolved":
        if incident is None:
            return None

        incident.last_seen = now
        incident.updated_at = now

        db.add(IncidentHistory(
            incident_id=incident.id,
            event_type="monitoring_alert_cleared",
            details=(
                "Monitoring reports that the alert cleared. "
                "Independent recovery verification is still required."
            )
        ))

        db.commit()
        db.refresh(incident)
        return incident

    # Update an existing incident instead of creating duplicates.
    if incident is not None:
        incident.repeat_count += 1
        incident.last_seen = now
        incident.updated_at = now
        incident.evidence = alert_data["evidence"]

        db.add(IncidentHistory(
            incident_id=incident.id,
            event_type="duplicate_alert_received",
            details=f"Repeated alert received. Count: {incident.repeat_count}"
        ))

        db.commit()
        db.refresh(incident)
        return incident

    # Classify new incident using centralized database rules.
    classification = classify_incident(db, alert_type)

    incident = Incident(
        incident_code=f"INC-{uuid4().hex[:8].upper()}",
        fingerprint=fingerprint,
        summary=alert_data["summary"],
        affected_device=device,
        alert_type=alert_type,
        severity=alert_data["severity"],
        evidence=alert_data["evidence"],

        incident_category=classification["incident_category"],
        risk_level=classification["risk_level"],
        approval_type=classification["approval_type"],
        recommended_action=classification["recommended_action"],
        automatic_execution_enabled=(
            classification["automatic_execution_enabled"]
        ),

        proposed_runbook=classification["runbook_id"],
        status="New",
        repeat_count=1,
        first_seen=alert_data.get("first_seen") or now,
        last_seen=now
    )

    db.add(incident)
    db.flush()

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type="incident_created",
        details=(
            f"New incident created. "
            f"Category: {incident.incident_category}; "
            f"Risk: {incident.risk_level}; "
            f"Approval: {incident.approval_type}."
        )
    ))

    db.commit()
    db.refresh(incident)

    # Every incident requiring human approval automatically enters Level 1
    # of the multi-level approval hierarchy with a backend deadline.
    if incident.approval_type == "HUMAN_APPROVAL_REQUIRED":
        try:
            create_approval_request(db=db, incident=incident)
            db.refresh(incident)
        except ValueError:
            pass

    if is_gemini_configured():
        try:
            ai_res = analyze_incident_with_gemini(incident, timeout_seconds=4.0)
            db.add(IncidentHistory(
                incident_id=incident.id,
                event_type="gemini_ai_analysis" if ai_res.get("used_gemini") else "ai_analysis",
                details=(
                    f"[{ai_res.get('provider')} · {ai_res.get('model')}] "
                    f"Root cause: {ai_res.get('root_cause')} | "
                    f"Action: {ai_res.get('recommended_action')}"
                ),
            ))
            db.commit()
        except Exception:
            db.rollback()

    return incident