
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
from backend.services.emergency_recovery import execute_autonomous_emergency_recovery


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
            # Lock the expired request atomically and activate Autonomous Emergency Recovery.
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
                            "EMERGENCY_PROCESSING",
                        ApprovalRequest.completed_at: now,
                        ApprovalRequest.updated_at: now
                    },
                    synchronize_session=False
                )
            )

            if updated != 1:
                db.rollback()
                continue

            db.expire(approval)
            approval = (
                db.query(ApprovalRequest)
                .filter(ApprovalRequest.id == request_id)
                .first()
            )
            incident = (
                db.query(Incident)
                .filter(Incident.id == incident_id)
                .first()
            )

            if approval is None or incident is None:
                db.rollback()
                continue

            db.add(ApprovalHistory(
                approval_request_id=request_id,
                incident_id=incident_id,
                approval_level=old_level,
                decision="FINAL_TIMEOUT",
                comments=(
                    "All 4 approval levels timed out. "
                    "Timeout is not treated as approval; activating Autonomous Emergency Recovery."
                )
            ))

            db.add(IncidentHistory(
                incident_id=incident_id,
                event_type="final_approval_timeout",
                details=(
                    "All four approval levels failed to respond before their deadlines. "
                    "Activating Autonomous Emergency Recovery."
                )
            ))

            recovery_result = execute_autonomous_emergency_recovery(
                db=db,
                approval=approval,
                incident=incident,
                now=now,
            )

            db.commit()

            processed.append({
                "approval_request_id": request_id,
                "result": recovery_result["recovery_status"],
                "final_level": old_level,
                "kb_procedure_code": recovery_result.get("kb_procedure_code"),
            })

    return processed
