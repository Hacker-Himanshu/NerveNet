from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Incident, IncidentHistory
from backend.schemas import ApprovalRequest
from backend.schemas import ExecutionOutcomeRequest


router = APIRouter(
    prefix="/incidents",
    tags=["Approvals"]
)


@router.post("/{incident_code}/request-approval")
def request_approval(
    incident_code: str,
    payload: ApprovalRequest,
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

    if incident.status not in ["New", "Investigating"]:
        raise HTTPException(
            status_code=409,
            detail="Incident is not eligible for approval"
        )

    incident.proposed_runbook = payload.proposed_runbook
    incident.status = "Waiting for approval"

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type="approval_requested",
        details=f"Runbook submitted for approval: {payload.proposed_runbook}"
    ))

    db.commit()
    db.refresh(incident)

    return {
        "message": "Repair proposal submitted for human approval",
        "incident_id": incident.incident_code,
        "proposed_runbook": incident.proposed_runbook,
        "status": incident.status
    }  
from backend.schemas import IncidentDecisionRequest
from datetime import datetime


@router.post("/{incident_code}/decision")
def submit_decision(
    incident_code: str,
    payload: IncidentDecisionRequest,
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

    if incident.status != "Waiting for approval":
        raise HTTPException(
            status_code=409,
            detail="Incident is not waiting for approval"
        )

    if not incident.proposed_runbook:
        raise HTTPException(
            status_code=409,
            detail="No proposed runbook available"
        )

    incident.decision = payload.decision
    incident.decision_reason = payload.reason
    incident.updated_at = datetime.utcnow()

    if payload.decision == "Approve":
        incident.status = "Fixing"
        event_type = "approval_approved"
        message = "Repair approved. Ready for runbook execution."

    elif payload.decision == "Reject":
        incident.status = "Needs attention"
        event_type = "approval_rejected"
        message = "Repair rejected. Human attention required."

    else:
        # Keep the incident waiting while the action is paused.
        incident.status = "Waiting for approval"
        event_type = "approval_paused"
        message = "Repair paused. No execution is permitted."

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type=event_type,
        details=(
            f"{message} Reason: {payload.reason or 'Not provided'}"
        )
    ))

    db.commit()
    db.refresh(incident)

    return {
        "incident_id": incident.incident_code,
        "decision": incident.decision,
        "status": incident.status,
        "message": message
    } 
@router.post("/{incident_code}/execution-outcome")
def report_execution_outcome(
    incident_code: str,
    payload: ExecutionOutcomeRequest,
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

    if incident.status != "Fixing":
        raise HTTPException(
            status_code=409,
            detail="Incident is not in the Fixing state"
        )

    incident.result = payload.explanation

    if payload.verification_passed:
        incident.status = "Resolved"
        event_type = "repair_verified"
        message = "Repair successfully verified."

    else:
        incident.status = "Needs attention"
        event_type = "repair_verification_failed"
        message = "Repair verification failed. Human attention required."

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type=event_type,
        details=payload.explanation
    ))

    db.commit()
    db.refresh(incident)

    return {
        "incident_id": incident.incident_code,
        "status": incident.status,
        "result": incident.result,
        "message": message
    }