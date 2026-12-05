from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import EmergencyRecoveryLog, Incident, IncidentHistory
from backend.routes.emergency_recovery import serialize_recovery_log
from backend.services.auth_security import get_current_user, require_roles
from backend.services.gemini_analyzer import (
    analyze_incident_with_gemini,
    get_gemini_status,
)


router = APIRouter(
    prefix="/incidents",
    tags=["Incidents"]
)


def incident_to_dict(incident):
    return {
        "incident_id": incident.incident_code,
        "summary": incident.summary,
        "affected_device": incident.affected_device,
        "alert_type": incident.alert_type,
        "severity": incident.severity,
        "incident_category": incident.incident_category,
        "risk_level": incident.risk_level,
        "approval_type": incident.approval_type,
        "recommended_action": incident.recommended_action,
        "automatic_execution_enabled": (
            incident.automatic_execution_enabled
        ),
        "proposed_runbook": incident.proposed_runbook,
        "evidence": incident.evidence,
        "status": incident.status,
        "repeat_count": incident.repeat_count,
        "decision": incident.decision,
        "decision_reason": incident.decision_reason,
        "result": incident.result,
        "first_seen": incident.first_seen,
        "last_seen": incident.last_seen,
        "created_at": incident.created_at,
        "updated_at": incident.updated_at
    }


@router.get("/")
def list_incidents(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    incidents = (
        db.query(Incident)
        .order_by(Incident.created_at.desc())
        .all()
    )

    return [incident_to_dict(incident) for incident in incidents]


@router.get("/ai/status")
def get_ai_engine_status(
    current_user=Depends(get_current_user),
):
    return get_gemini_status()


@router.post("/{incident_code}/ai-analyze")
def analyze_incident_with_ai(
    incident_code: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    incident = (
        db.query(Incident)
        .filter(Incident.incident_code == incident_code)
        .first()
    )
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")

    analysis = analyze_incident_with_gemini(incident)

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type="gemini_ai_analysis" if analysis.get("used_gemini") else "ai_analysis",
        details=(
            f"[{analysis.get('provider')}] Root cause: {analysis.get('root_cause')} | "
            f"Recommended: {analysis.get('recommended_action')}"
        ),
    ))
    db.commit()

    return {
        "incident_id": incident.incident_code,
        **analysis,
    }


@router.get("/{incident_code}")
def get_incident(
    incident_code: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    incident = (
        db.query(Incident)
        .filter(Incident.incident_code == incident_code)
        .first()
    )

    if incident is None:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    result = incident_to_dict(incident)

    result["history"] = [
        {
            "event_type": event.event_type,
            "details": event.details,
            "created_at": event.created_at
        }
        for event in sorted(
            incident.history,
            key=lambda event: event.created_at
        )
    ]

    recovery_log = (
        db.query(EmergencyRecoveryLog)
        .filter(EmergencyRecoveryLog.incident_id == incident.id)
        .order_by(EmergencyRecoveryLog.created_at.desc())
        .first()
    )
    result["emergency_recovery"] = (
        serialize_recovery_log(recovery_log) if recovery_log else None
    )

    return result


@router.post("/{incident_code}/investigate")
def start_investigation(
    incident_code: str,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(
            "NETWORK_OPERATOR",
            "SENIOR_NETWORK_ENGINEER",
            "NETWORK_ADMINISTRATOR",
            "SUPER_ADMIN"
        )
    )
):
    incident = (
        db.query(Incident)
        .filter(Incident.incident_code == incident_code)
        .first()
    )

    if incident is None:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    if incident.status != "New":
        raise HTTPException(
            status_code=409,
            detail="Only new incidents can enter investigation"
        )

    incident.status = "Investigating"
    incident.updated_at = datetime.utcnow()

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type="investigation_started",
        details=(
            f"Investigation started by {current_user.username} "
            f"({current_user.role})."
        )
    ))

    db.commit()
    db.refresh(incident)

    return {
        "incident_id": incident.incident_code,
        "status": incident.status,
        "message": "Incident investigation started."
    }