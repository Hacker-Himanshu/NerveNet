from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db

from backend.models import (
    Incident,
    IncidentHistory,
    ApprovalRequest as ApprovalRequestModel,
    ApprovalHistory
)

from backend.schemas import (
    ApprovalRequest,
    ExecutionOutcomeRequest,
    IncidentDecisionRequest
)

from backend.services.approval_manager import create_approval_request
router = APIRouter(
    prefix="/incidents",
    tags=["Approvals"]
)
from backend.services.auth_security import get_current_user
from backend.services.auth_security import require_roles

@router.post("/{incident_code}/request-approval")
def request_approval(
    incident_code: str,
    payload: ApprovalRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(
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

    if incident.status not in ["New", "Investigating"]:
        raise HTTPException(
            status_code=409,
            detail="Incident is not eligible for approval"
        )

    incident.proposed_runbook = payload.proposed_runbook

    try:
        approval = create_approval_request(
            db=db,
            incident=incident
        )

    except ValueError as error:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=str(error)
        )

    return {
        "message": "Multi-level approval request created",
        "incident_id": incident.incident_code,
        "approval_request_id": approval.id,
        "proposed_runbook": incident.proposed_runbook,
        "current_level": approval.current_level,
        "assigned_role": approval.assigned_role,
        "approval_status": approval.approval_status,
        "deadline": approval.deadline
    }







@router.post("/{incident_code}/decision")
def submit_decision(
    incident_code: str,
    payload: IncidentDecisionRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    now = datetime.utcnow()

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

    approval = (
        db.query(ApprovalRequestModel)
        .filter(
            ApprovalRequestModel.incident_id == incident.id,
            ApprovalRequestModel.approval_status == "WAITING"
        )
        .order_by(ApprovalRequestModel.created_at.desc())
        .first()
    )

    if approval is None:
        raise HTTPException(
            status_code=409,
            detail="No active approval request found"
        )

    if approval.assigned_role != current_user.role:
        raise HTTPException(
            status_code=403,
            detail="You are not authorized for this approval level."
        )

    if approval.deadline <= now:
        raise HTTPException(
            status_code=409,
            detail="Approval deadline has passed"
        )

    if payload.decision == "Reject" and not (
        payload.reason and payload.reason.strip()
    ):
        raise HTTPException(
            status_code=422,
            detail="A rejection reason is required"
        )

    if payload.decision == "Approve":
        new_approval_status = "APPROVED"
        incident_status = "Fixing"
        event_type = "approval_approved"
        message = "Approval recorded."

    elif payload.decision == "Reject":
        new_approval_status = "REJECTED"
        incident_status = "Needs attention"
        event_type = "approval_rejected"
        message = "Repair rejected. Execution is not permitted."

    else:
        new_approval_status = "WAITING"
        incident_status = "Waiting for approval"
        event_type = "approval_paused"
        message = "Approval paused. Execution is not permitted."

    # Atomic conditional update prevents a second
    # approval or rejection from completing the same request.
    updated = (
        db.query(ApprovalRequestModel)
        .filter(
            ApprovalRequestModel.id == approval.id,
            ApprovalRequestModel.approval_status == "WAITING",
            ApprovalRequestModel.assigned_role == current_user.role,
            ApprovalRequestModel.deadline > now
        )
        .update(
            {
                ApprovalRequestModel.approval_status:
                    new_approval_status,
                ApprovalRequestModel.completed_at:
                    now if new_approval_status != "WAITING" else None,
                ApprovalRequestModel.updated_at: now
            },
            synchronize_session=False
        )
    )

    if updated != 1:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This approval request was already processed or expired."
        )

    incident.decision = payload.decision
    incident.decision_reason = payload.reason
    incident.status = incident_status
    incident.updated_at = now

    db.add(ApprovalHistory(
        approval_request_id=approval.id,
        incident_id=incident.id,
        approval_level=approval.current_level,
        administrator=current_user.username,
        administrator_role=current_user.role,
        decision=payload.decision.upper(),
        comments=payload.reason
    ))

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type=event_type,
        details=message
    ))

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(incident)

    return {
        "incident_id": incident.incident_code,
        "approval_request_id": approval.id,
        "administrator": current_user.username,
        "administrator_role": current_user.role,
        "decision": new_approval_status,
        "status": incident.status,
        "message": message
    }


@router.post("/{incident_code}/execution-outcome")
def report_execution_outcome(
    incident_code: str,
    payload: ExecutionOutcomeRequest,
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

    approval = (
        db.query(ApprovalRequestModel)
        .filter(
            ApprovalRequestModel.incident_id == incident.id,
            ApprovalRequestModel.approval_status == "APPROVED"
        )
        .order_by(ApprovalRequestModel.created_at.desc())
        .first()
    )

    if approval is None:
        raise HTTPException(
            status_code=409,
            detail="No approved repair request found"
        )

    if approval.assigned_role != current_user.role:
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to report this outcome."
        )

    if incident.status != "Fixing":
        raise HTTPException(
            status_code=409,
            detail="Incident is not in the Fixing state"
        )

    now = datetime.utcnow()

    incident.result = payload.explanation

    if payload.verification_passed:
        incident.status = "Resolved"
        event_type = "repair_verified"
        message = "Repair outcome reported as verified."

    else:
        incident.status = "Needs attention"
        event_type = "repair_verification_failed"
        message = "Repair verification failed. Human attention required."

    incident.updated_at = now

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type=event_type,
        details=(
            f"Reported by {current_user.username} "
            f"({current_user.role}). {payload.explanation}"
        )
    ))

    db.commit()
    db.refresh(incident)

    return {
        "incident_id": incident.incident_code,
        "administrator": current_user.username,
        "administrator_role": current_user.role,
        "status": incident.status,
        "result": incident.result,
        "message": message
    }