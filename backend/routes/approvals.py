from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db

from backend.models import (
    Incident,
    IncidentHistory,
    ApprovalRequest as ApprovalRequestModel,
    ApprovalHistory,
    RunbookExecution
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

    if (
        approval.assigned_role != current_user.role
        and current_user.role != "SUPER_ADMIN"
    ):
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
        incident_status = "Resolved"
        event_type = "approval_approved"
        message = (
            "Approval accepted. Approved workflow completed (SIMULATED_EXECUTION) "
            "and incident resolved."
        )

    elif payload.decision == "Reject":
        new_approval_status = "REJECTED"
        incident_status = "Rejected"
        event_type = "approval_rejected"
        message = "Approval rejected. Incident marked as Rejected and no repair was executed."

    else:
        new_approval_status = "WAITING"
        incident_status = "Waiting for approval"
        event_type = "approval_paused"
        message = "Approval paused. Execution is not permitted."

    # Atomic conditional update prevents a second
    # approval or rejection from completing the same request.
    update_filters = [
        ApprovalRequestModel.id == approval.id,
        ApprovalRequestModel.approval_status == "WAITING",
        ApprovalRequestModel.deadline > now,
    ]
    if current_user.role != "SUPER_ADMIN":
        update_filters.append(
            ApprovalRequestModel.assigned_role == current_user.role
        )

    updated = (
        db.query(ApprovalRequestModel)
        .filter(*update_filters)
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

    if payload.decision == "Approve":
        runbook_name = incident.proposed_runbook or "approved_recovery_workflow"
        incident.result = (
            f"Accepted by {current_user.username} ({current_user.role}). "
            f"Runbook '{runbook_name}' executed in SIMULATED_EXECUTION mode "
            "and incident resolved."
        )
        db.add(RunbookExecution(
            runbook_id=runbook_name,
            runbook_name=runbook_name,
            incident_id=incident.id,
            incident_code=incident.incident_code,
            affected_device=incident.affected_device,
            executed_by=current_user.username,
            executed_role=current_user.role,
            execution_mode="SIMULATED_EXECUTION",
            execution_status="SIMULATED_COMPLETED",
            safety_checks_passed=True,
            verification_status="HUMAN_APPROVED_RESOLVED",
            summary=(
                f"Approved by {current_user.username} ({current_user.role}) "
                f"at Level {approval.current_level}; simulated runbook "
                f"'{runbook_name}' completed and incident resolved."
            ),
            details=payload.reason,
            created_at=now
        ))
    elif payload.decision == "Reject":
        incident.result = (
            f"Rejected by {current_user.username} ({current_user.role}): "
            f"{payload.reason}"
        )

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

    if payload.decision == "Approve":
        db.add(IncidentHistory(
            incident_id=incident.id,
            event_type="incident_resolved",
            details=(
                f"Incident resolved after Level {approval.current_level} "
                f"approval by {current_user.username} ({current_user.role})."
            )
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