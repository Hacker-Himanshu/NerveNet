
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_

from backend.database import get_db

from backend.models import (
    Incident,
    ApprovalRequest,
    ApprovalLevel,
    ApprovalHistory,
    ApprovalNotification,
    EmergencyRecoveryLog
)
from backend.routes.emergency_recovery import serialize_recovery_log

from backend.services.auth_security import get_current_user


router = APIRouter(
    prefix="/approvals",
    tags=["Approval Dashboard"]
)


# =====================================================
# 1. GET PENDING APPROVALS
# =====================================================

@router.get("/pending")
def get_pending_approvals(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    results = (
        db.query(ApprovalRequest, Incident)
        .join(
            Incident,
            ApprovalRequest.incident_id == Incident.id
        )
        .filter(ApprovalRequest.approval_status == "WAITING")
        .order_by(ApprovalRequest.created_at.desc())
        .all()
    )

    return [
        {
            "approval_request_id": request.id,
            "incident_id": incident.incident_code,
            "summary": incident.summary,
            "affected_device": incident.affected_device,
            "severity": incident.severity,
            "proposed_runbook": incident.proposed_runbook,
            "current_level": request.current_level,
            "assigned_role": request.assigned_role,
            "approval_status": request.approval_status,
            "deadline": request.deadline,
            "created_at": request.created_at
        }
        for request, incident in results
    ]


@router.get("/requests")
def get_approval_requests(
    status: str | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """List approval requests across all escalation levels and statuses."""
    query = (
        db.query(ApprovalRequest, Incident)
        .join(
            Incident,
            ApprovalRequest.incident_id == Incident.id
        )
    )

    if status:
        query = query.filter(
            ApprovalRequest.approval_status == status.upper()
        )

    results = query.order_by(
        ApprovalRequest.created_at.desc()
    ).all()
    results.sort(
        key=lambda pair: (
            0 if pair[0].approval_status == "WAITING" else 1,
            -(pair[0].created_at.timestamp() if pair[0].created_at else 0),
        )
    )

    request_ids = [req.id for req, _ in results]
    recovery_map = {}
    if request_ids:
        recovery_rows = (
            db.query(EmergencyRecoveryLog)
            .filter(EmergencyRecoveryLog.approval_request_id.in_(request_ids))
            .order_by(EmergencyRecoveryLog.created_at.desc())
            .all()
        )
        for rlog in recovery_rows:
            recovery_map.setdefault(rlog.approval_request_id, serialize_recovery_log(rlog))

    return [
        {
            "approval_request_id": request.id,
            "incident_id": incident.incident_code,
            "summary": incident.summary,
            "affected_device": incident.affected_device,
            "severity": incident.severity,
            "proposed_runbook": incident.proposed_runbook,
            "current_level": request.current_level,
            "assigned_role": request.assigned_role,
            "approval_status": request.approval_status,
            "deadline": request.deadline,
            "created_at": request.created_at,
            "completed_at": request.completed_at,
            "emergency_recovery": recovery_map.get(request.id),
        }
        for request, incident in results
    ]


# =====================================================
# 2. GET APPROVAL HIERARCHY
# =====================================================

@router.get("/hierarchy")
def get_approval_hierarchy(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    levels = (
        db.query(ApprovalLevel)
        .order_by(ApprovalLevel.level_number)
        .all()
    )

    return [
        {
            "level_number": level.level_number,
            "level_name": level.level_name,
            "assigned_role": level.assigned_role,
            "timeout_minutes": level.approval_timeout_minutes,
            "is_active": level.is_active
        }
        for level in levels
    ]


# =====================================================
# 3. GET APPROVAL DETAILS
# =====================================================

@router.get("/requests/{approval_request_id}")
def get_approval_details(
    approval_request_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    request = (
        db.query(ApprovalRequest)
        .filter(ApprovalRequest.id == approval_request_id)
        .first()
    )

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Approval request not found"
        )

    incident = (
        db.query(Incident)
        .filter(Incident.id == request.incident_id)
        .first()
    )

    recovery_log = (
        db.query(EmergencyRecoveryLog)
        .filter(EmergencyRecoveryLog.approval_request_id == request.id)
        .order_by(EmergencyRecoveryLog.created_at.desc())
        .first()
    )

    return {
        "approval_request_id": request.id,
        "incident_id": incident.incident_code,
        "summary": incident.summary,
        "affected_device": incident.affected_device,
        "severity": incident.severity,
        "evidence": incident.evidence,
        "proposed_runbook": incident.proposed_runbook,
        "current_level": request.current_level,
        "assigned_role": request.assigned_role,
        "approval_status": request.approval_status,
        "deadline": request.deadline,
        "created_at": request.created_at,
        "completed_at": request.completed_at,
        "emergency_recovery": (
            serialize_recovery_log(recovery_log) if recovery_log else None
        ),
    }


# =====================================================
# 4. GET APPROVAL HISTORY
# =====================================================

@router.get("/requests/{approval_request_id}/history")  
def get_approval_history(
    approval_request_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    request = (
        db.query(ApprovalRequest)
        .filter(ApprovalRequest.id == approval_request_id)
        .first()
    )

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Approval request not found"
        )

    history = (
        db.query(ApprovalHistory)
        .filter(
            ApprovalHistory.approval_request_id
            == approval_request_id
        )
        .order_by(ApprovalHistory.timestamp)
        .all()
    )

    return [
        {
            "level": event.approval_level,
            "administrator": event.administrator,
            "administrator_role": event.administrator_role,
            "decision": event.decision,
            "comments": event.comments,
            "timestamp": event.timestamp
        }
        for event in history
    ]


# =====================================================
# 5. GET ADMINISTRATOR NOTIFICATIONS
# =====================================================

@router.get("/notifications")
def get_notifications(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    conditions = [
        ApprovalNotification.recipient_role == current_user.role
    ]

    if current_user.username:
        conditions.append(
            ApprovalNotification.recipient_user
            == current_user.username
        )

    if current_user.role == "SUPER_ADMIN":
        conditions.append(
            ApprovalNotification.recipient_role.in_(
                ["MANAGEMENT_TEAM", "EMERGENCY_RESPONSE_TEAM"]
            )
        )

    notifications = (
        db.query(ApprovalNotification, ApprovalRequest, Incident)
        .join(
            ApprovalRequest,
            ApprovalNotification.approval_request_id == ApprovalRequest.id
        )
        .join(
            Incident,
            ApprovalRequest.incident_id == Incident.id
        )
        .filter(or_(*conditions))
        .order_by(ApprovalNotification.created_at.desc())
        .all()
    )

    return [
        {
            "notification_id": item.id,
            "approval_request_id": item.approval_request_id,
            "approval_status": req.approval_status,
            "current_level": req.current_level,
            "assigned_role": req.assigned_role,
            "deadline": req.deadline,
            "incident_id": inc.incident_code,
            "notification_type": item.notification_type,
            "recipient_role": item.recipient_role,
            "message": item.message,
            "is_read": item.is_read,
            "created_at": item.created_at
        }
        for item, req, inc in notifications
    ]


# =====================================================
# 6. MARK NOTIFICATION AS READ
# =====================================================

@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    notification = (
        db.query(ApprovalNotification)
        .filter(ApprovalNotification.id == notification_id)
        .first()
    )

    if notification is None:
        raise HTTPException(
            status_code=404,
            detail="Notification not found"
        )

    authorized = (
        notification.recipient_role == current_user.role
        or notification.recipient_user == current_user.username
        or current_user.role == "SUPER_ADMIN"
    )

    if not authorized:
        raise HTTPException(
            status_code=403,
            detail="You cannot access this notification."
        )

    notification.is_read = True
    db.commit()

    return {
        "message": "Notification marked as read",
        "notification_id": notification.id,
        "is_read": notification.is_read
    }
