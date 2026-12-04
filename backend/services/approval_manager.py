
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from backend.models import (
    Incident,
    IncidentHistory,
    ApprovalLevel,
    ApprovalRequest,
    ApprovalHistory,
    ApprovalNotification
)


def create_approval_request(
    db: Session,
    incident: Incident
):
    """Create a multi-level approval request at Level 1."""

    # Check whether this incident already has a pending request.
    existing_request = (
        db.query(ApprovalRequest)
        .filter(
            ApprovalRequest.incident_id == incident.id,
            ApprovalRequest.approval_status == "WAITING"
        )
        .first()
    )

    if existing_request:
        raise ValueError(
            "An active approval request already exists for this incident."
        )

    # Retrieve the active Level 1 configuration.
    level = (
        db.query(ApprovalLevel)
        .filter(
            ApprovalLevel.level_number == 1,
            ApprovalLevel.is_active.is_(True)
        )
        .first()
    )

    if level is None:
        raise ValueError(
            "No active Level 1 approval configuration exists."
        )

    now = datetime.utcnow()

    deadline = now + timedelta(
        minutes=level.approval_timeout_minutes
    )

    try:
        # Create the approval request.
        request = ApprovalRequest(
            incident_id=incident.id,
            current_level=level.level_number,
            assigned_role=level.assigned_role,
            assigned_user=None,
            approval_status="WAITING",
            created_at=now,
            deadline=deadline
        )

        db.add(request)
        db.flush()

        # Record the initial assignment.
        db.add(ApprovalHistory(
            approval_request_id=request.id,
            incident_id=incident.id,
            approval_level=level.level_number,
            administrator=None,
            administrator_role=level.assigned_role,
            decision="REQUEST_CREATED",
            comments="Approval request assigned to Level 1."
        ))

        # Store a notification for Level 1.
        db.add(ApprovalNotification(
            approval_request_id=request.id,
            recipient_role=level.assigned_role,
            recipient_user=None,
            notification_type="NEW_APPROVAL_REQUEST",
            message=(
                f"Incident {incident.incident_code} "
                "requires human approval."
            )
        ))

        # Update the incident.
        incident.status = "Waiting for approval"
        incident.updated_at = now

        db.add(IncidentHistory(
            incident_id=incident.id,
            event_type="multi_level_approval_created",
            details=(
                "Approval request created and assigned to "
                "Level 1 - Network Operator."
            )
        ))

        db.commit()
        db.refresh(request)

        return request

    except Exception:
        db.rollback()
        raise

