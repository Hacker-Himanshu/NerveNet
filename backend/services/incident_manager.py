from datetime import datetime
from uuid import uuid4
from hashlib import sha256

from sqlalchemy.orm import Session

from backend.models import Incident, IncidentHistory


def create_or_update_incident(
    db: Session,
    alert_data: dict
):
    """Create a new incident or update an existing one."""

    now = datetime.utcnow()

    alert_name = alert_data["alert_name"]
    device = alert_data["affected_device"]
    alert_type = alert_data["alert_type"]

    # Use the monitoring fingerprint or generate a stable fallback.
    fingerprint = alert_data.get("fingerprint")

    if not fingerprint:
        fingerprint_source = f"{alert_name}:{device}:{alert_type}"
        fingerprint = sha256(
            fingerprint_source.encode("utf-8")
        ).hexdigest()

    # Find an existing unresolved incident.
    incident = (
        db.query(Incident)
        .filter(Incident.fingerprint == fingerprint)
        .filter(Incident.status != "Resolved")
        .first()
    )

    alert_status = alert_data["status"]

    if alert_status not in {"firing", "resolved"}:
        raise ValueError("Unsupported alert status")

    # Handle a resolved monitoring alert.
    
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

    # Handle a resolved monitoring alert.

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
    
    # Create a new incident.
    
    incident = Incident(
        incident_code=f"INC-{uuid4().hex[:8].upper()}",
        fingerprint=fingerprint,
        summary=alert_data["summary"],
        affected_device=device,
        alert_type=alert_type,
        severity=alert_data["severity"],
        evidence=alert_data["evidence"],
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
        details=f"New {alert_type} alert received from {device}."
    ))

    db.commit()
    db.refresh(incident)

    return incident