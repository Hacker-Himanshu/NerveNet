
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


def process_expired_approvals(db: Session):
    """
    Process expired approval requests.

    Escalate to the next active approval level.
    If no higher active level exists, require manual attention.
    """

    now = datetime.utcnow()

    expired_ids = [
        row[0]
        for row in (
            db.query(ApprovalRequest.id)
            .filter(
                ApprovalRequest.approval_status == "WAITING",
                ApprovalRequest.deadline <= now
            )
            .all()
        )
    ]

    processed = []

    for request_id in expired_ids:

        approval = (
            db.query(ApprovalRequest)
            .filter(ApprovalRequest.id == request_id)
            .first()
        )

        if approval is None:
            continue

        if approval.approval_status != "WAITING":
            continue

        old_level = approval.current_level
        incident_id = approval.incident_id

        # Find the next active approval level.
        next_level = (
            db.query(ApprovalLevel)
            .filter(
                ApprovalLevel.level_number > old_level,
                ApprovalLevel.is_active.is_(True)
            )
            .order_by(ApprovalLevel.level_number.asc())
            .first()
        )

        # Use a conditional update to prevent two workers
        # from escalating the same request simultaneously.
        if next_level is not None:

            new_deadline = now + timedelta(
                minutes=next_level.approval_timeout_minutes
            )

            updated = (
                db.query(ApprovalRequest)
                .filter(
                    ApprovalRequest.id == request_id,
                    ApprovalRequest.approval_status == "WAITING",
                    ApprovalRequest.current_level == old_level,
                    ApprovalRequest.deadline <= now
                )
                .update(
                    {
                        ApprovalRequest.current_level:
                            next_level.level_number,
                        ApprovalRequest.assigned_role:
                            next_level.assigned_role,
                        ApprovalRequest.assigned_user: None,
                        ApprovalRequest.deadline: new_deadline,
                        ApprovalRequest.updated_at: now
                    },
                    synchronize_session=False
                )
            )

            if updated != 1:
                db.rollback()
                continue

            incident = (
                db.query(Incident)
                .filter(Incident.id == incident_id)
                .first()
            )

            if incident is None:
                db.rollback()
                continue

            # Record timeout at the previous level.
            db.add(ApprovalHistory(
                approval_request_id=request_id,
                incident_id=incident_id,
                approval_level=old_level,
                decision="TIMEOUT",
                comments="No decision received before the deadline."
            ))

            # Record assignment to the next level.
            db.add(ApprovalHistory(
                approval_request_id=request_id,
                incident_id=incident_id,
                approval_level=next_level.level_number,
                administrator_role=next_level.assigned_role,
                decision="ESCALATED",
                comments=f"Escalated from Level {old_level}."
            ))

            db.add(ApprovalNotification(
                approval_request_id=request_id,
                recipient_role=next_level.assigned_role,
                notification_type="APPROVAL_ESCALATED",
                message=(
                    f"Incident {incident.incident_code} was escalated "
                    f"from Level {old_level} to Level "
                    f"{next_level.level_number} because no decision "
                    "was received before the deadline."
                )
            ))

            db.add(IncidentHistory(
                incident_id=incident_id,
                event_type="approval_escalated",
                details=(
                    f"Approval automatically escalated from Level "
                    f"{old_level} to Level {next_level.level_number}."
                )
            ))

            db.commit()

            processed.append({
                "approval_request_id": request_id,
                "result": "ESCALATED",
                "previous_level": old_level,
                "current_level": next_level.level_number
            })

        else:

            # No higher active level exists.
            # Stop the approval process and require manual attention.
            updated = (
                db.query(ApprovalRequest)
                .filter(
                    ApprovalRequest.id == request_id,
                    ApprovalRequest.approval_status == "WAITING",
                    ApprovalRequest.current_level == old_level,
                    ApprovalRequest.deadline <= now
                )
                .update(
                    {
                        ApprovalRequest.approval_status:
                            "NEEDS_ATTENTION",
                        ApprovalRequest.completed_at: now,
                        ApprovalRequest.updated_at: now
                    },
                    synchronize_session=False
                )
            )

            if updated != 1:
                db.rollback()
                continue

            incident = (
                db.query(Incident)
                .filter(Incident.id == incident_id)
                .first()
            )

            if incident is None:
                db.rollback()
                continue

            incident.status = "Needs attention"
            incident.updated_at = now

            db.add(ApprovalHistory(
                approval_request_id=request_id,
                incident_id=incident_id,
                approval_level=old_level,
                decision="FINAL_TIMEOUT",
                comments=(
                    "Final approval deadline expired. "
                    "Manual intervention is required."
                )
            ))

            db.add(ApprovalNotification(
                approval_request_id=request_id,
                recipient_role="MANAGEMENT_TEAM",
                notification_type="FINAL_APPROVAL_TIMEOUT",
                message=(
                    f"Incident {incident.incident_code} reached "
                    "the final approval timeout. Manual intervention "
                    "is required. No repair was authorized."
                )
            ))

            db.add(IncidentHistory(
                incident_id=incident_id,
                event_type="final_approval_timeout",
                details=(
                    "Final approval authority did not respond. "
                    "Incident requires manual intervention."
                )
            ))

            db.commit()

            processed.append({
                "approval_request_id": request_id,
                "result": "NEEDS_ATTENTION",
                "final_level": old_level
            })

    return processed
