from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Incident
from datetime import datetime
from backend.models import Incident, IncidentHistory

router = APIRouter(
    prefix="/incidents",
    tags=["Incidents"]
)


@router.get("/")
def list_incidents(db: Session = Depends(get_db)):

    incidents = (
        db.query(Incident)
        .order_by(Incident.created_at.desc())
        .all()
    )

    return [
        {
            "incident_id": incident.incident_code,
            "summary": incident.summary,
            "affected_device": incident.affected_device,
            "alert_type": incident.alert_type,
            "severity": incident.severity,
            "status": incident.status,
            "proposed_runbook": incident.proposed_runbook,
            "decision": incident.decision,
            "decision_reason": incident.decision_reason,
            "result": incident.result,
            "repeat_count": incident.repeat_count,
            "created_at": incident.created_at,
            "updated_at": incident.updated_at
        }
        for incident in incidents
    ]
@router.get("/{incident_code}")
def get_incident(
    incident_code: str,
    db: Session = Depends(get_db)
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

    return {
        "incident_id": incident.incident_code,
        "summary": incident.summary,
        "affected_device": incident.affected_device,
        "alert_type": incident.alert_type,
        "severity": incident.severity,
        "evidence": incident.evidence,
        "status": incident.status,
        "repeat_count": incident.repeat_count,
        "decision": incident.decision,
        "decision_reason": incident.decision_reason,
        "result": incident.result,
        "created_at": incident.created_at,
        "updated_at": incident.updated_at,
        "history": [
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
    }
@router.post("/{incident_code}/investigate")
def start_investigation(
    incident_code: str,
    db: Session = Depends(get_db)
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
        details="Network administrator started investigating this incident."
    ))

    db.commit()
    db.refresh(incident)

    return {
        "incident_id": incident.incident_code,
        "status": incident.status,
        "message": "Incident investigation started."
    }   