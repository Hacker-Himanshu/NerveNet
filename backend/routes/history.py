from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import (
    ApprovalConfigAudit,
    ApprovalHistory,
    EmergencyRecoveryLog,
    Incident,
    IncidentHistory,
    RunbookExecution,
)
from backend.services.auth_security import get_current_user


router = APIRouter(
    prefix="/history",
    tags=["History"],
)


def _categorize_incident_event(event_type: str) -> tuple[str, str, str]:
    normalized = event_type.lower()
    if "emergency_recovery" in normalized:
        if "resolved" in normalized:
            status = "Resolved"
        elif "failed" in normalized:
            status = "Recovery Failed"
        elif "blocked" in normalized:
            status = "Needs Attention"
        else:
            status = "Activated"
        return ("Emergency Recovery", event_type.replace("_", " ").title(), status)
    if "escalat" in normalized or "timeout" in normalized:
        return (
            "Escalation",
            event_type.replace("_", " ").title(),
            "Needs Attention" if "final" in normalized else "Escalated",
        )
    if "approval" in normalized:
        if "approved" in normalized:
            status = "Approved"
        elif "rejected" in normalized:
            status = "Rejected"
        elif "paused" in normalized:
            status = "Paused"
        else:
            status = "Pending"
        return ("Approval", event_type.replace("_", " ").title(), status)
    if "runbook" in normalized:
        return ("Runbook", event_type.replace("_", " ").title(), "Simulated")
    if "repair_verified" == normalized:
        return ("Verification", "Repair Verified", "Verified")
    if "repair_verification_failed" == normalized:
        return ("Verification", "Repair Verification Failed", "Needs Attention")
    if "investigation" in normalized:
        return ("Incident", "Investigation Started", "Investigating")
    if "cleared" in normalized:
        return ("Incident", "Monitoring Alert Cleared", "Investigating")
    if "duplicate" in normalized:
        return ("Incident", "Duplicate Alert Correlated", "Detected")
    return ("Incident", event_type.replace("_", " ").title(), "Detected")


def _categorize_approval_decision(decision: str, level: int) -> tuple[str, str, str]:
    upper = decision.upper()
    if upper in {
        "EMERGENCY_RECOVERY_TRIGGERED",
        "EMERGENCY_RESOLVED",
        "RECOVERY_FAILED",
        "EMERGENCY_BLOCKED",
    }:
        status_map = {
            "EMERGENCY_RECOVERY_TRIGGERED": "Activated",
            "EMERGENCY_RESOLVED": "Resolved",
            "RECOVERY_FAILED": "Recovery Failed",
            "EMERGENCY_BLOCKED": "Needs Attention",
        }
        return (
            "Emergency Recovery",
            upper.replace("_", " ").title(),
            status_map[upper],
        )
    if upper in {"TIMEOUT", "ESCALATED", "FINAL_TIMEOUT"}:
        status = "Needs Attention" if upper == "FINAL_TIMEOUT" else "Escalated"
        title_map = {
            "TIMEOUT": f"Level {level} Approval Timeout",
            "ESCALATED": f"Approval Escalated to Level {level}",
            "FINAL_TIMEOUT": f"Level {level} Final Approval Timeout",
        }
        return ("Escalation", title_map[upper], status)
    if upper == "APPROVE":
        return ("Approval", f"Level {level} Approved", "Approved")
    if upper == "REJECT":
        return ("Approval", f"Level {level} Rejected", "Rejected")
    if upper == "PAUSE":
        return ("Approval", f"Level {level} Paused", "Paused")
    if upper == "REQUEST_CREATED":
        return ("Approval", f"Approval Request Created (Level {level})", "Pending")
    return ("Approval", f"Level {level} {decision.title()}", decision.title())


@router.get("")
def get_activity_history(
    limit: int = 200,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    bounded_limit = max(1, min(limit, 500))
    events: list[dict] = []

    incident_rows = (
        db.query(IncidentHistory, Incident)
        .join(Incident, IncidentHistory.incident_id == Incident.id)
        .order_by(IncidentHistory.created_at.desc())
        .limit(bounded_limit)
        .all()
    )

    for item, incident in incident_rows:
        category, title, status = _categorize_incident_event(item.event_type)
        events.append({
            "id": f"INC-EVT-{item.id}",
            "source": "incident_history",
            "category": category,
            "title": title,
            "description": item.details or incident.summary,
            "status": status,
            "incident_id": incident.incident_code,
            "incident_category": incident.incident_category,
            "affected_device": incident.affected_device,
            "administrator": None,
            "administrator_role": None,
            "decision": None,
            "reason": None,
            "timestamp": item.created_at,
        })

    approval_rows = (
        db.query(ApprovalHistory, Incident)
        .join(Incident, ApprovalHistory.incident_id == Incident.id)
        .order_by(ApprovalHistory.timestamp.desc())
        .limit(bounded_limit)
        .all()
    )

    for item, incident in approval_rows:
        category, title, status = _categorize_approval_decision(
            item.decision,
            item.approval_level,
        )
        actor_label = (
            f"{item.administrator} ({item.administrator_role})"
            if item.administrator and item.administrator_role
            else item.administrator or item.administrator_role or "NerveNet Escalation System"
        )
        events.append({
            "id": f"APR-EVT-{item.id}",
            "source": "approval_history",
            "category": category,
            "title": title,
            "description": (
                item.comments
                or f"Approval workflow decision '{item.decision}' recorded for {incident.incident_code} by {actor_label}."
            ),
            "status": status,
            "incident_id": incident.incident_code,
            "incident_category": incident.incident_category,
            "affected_device": incident.affected_device,
            "administrator": item.administrator,
            "administrator_role": item.administrator_role,
            "decision": item.decision,
            "reason": item.comments,
            "timestamp": item.timestamp,
        })

    execution_rows = (
        db.query(RunbookExecution, Incident)
        .outerjoin(Incident, RunbookExecution.incident_id == Incident.id)
        .order_by(RunbookExecution.created_at.desc())
        .limit(bounded_limit)
        .all()
    )

    for item, incident in execution_rows:
        events.append({
            "id": f"RBK-EVT-{item.id}",
            "source": "runbook_execution",
            "category": "Runbook",
            "title": f"Runbook Executed ({item.execution_mode}): {item.runbook_name}",
            "description": item.details or item.summary,
            "status": "Simulated" if item.execution_status == "SIMULATED_COMPLETED" else item.execution_status,
            "incident_id": item.incident_code or (incident.incident_code if incident else "N/A"),
            "incident_category": incident.incident_category if incident else "UNKNOWN INCIDENT",
            "affected_device": item.affected_device,
            "administrator": item.executed_by,
            "administrator_role": item.executed_role,
            "decision": item.execution_status,
            "reason": item.summary,
            "timestamp": item.created_at,
        })

    emergency_rows = (
        db.query(EmergencyRecoveryLog, Incident)
        .join(Incident, EmergencyRecoveryLog.incident_id == Incident.id)
        .order_by(EmergencyRecoveryLog.created_at.desc())
        .limit(bounded_limit)
        .all()
    )

    for item, incident in emergency_rows:
        status_label = (
            "Resolved"
            if item.recovery_status == "RESOLVED"
            else "Recovery Failed"
            if item.recovery_status == "RECOVERY_FAILED"
            else "Needs Attention"
        )
        events.append({
            "id": f"EMR-EVT-{item.id}",
            "source": "emergency_recovery",
            "category": "Emergency Recovery",
            "title": (
                f"Autonomous Emergency Recovery: "
                f"{item.kb_procedure_code or 'Blocked (No Safe KB Procedure)'}"
            ),
            "description": (
                f"{item.ai_analysis} | "
                f"{item.verification_details or item.execution_details or ''}"
            ),
            "status": status_label,
            "incident_id": item.incident_code,
            "incident_category": incident.incident_category,
            "affected_device": incident.affected_device,
            "administrator": "NerveNet Autonomous Recovery",
            "administrator_role": "AUTONOMOUS_RECOVERY_ENGINE",
            "decision": item.recovery_status,
            "reason": item.execution_details,
            "timestamp": item.created_at,
        })

    if current_user.role == "SUPER_ADMIN":
        audit_rows = (
            db.query(ApprovalConfigAudit)
            .order_by(ApprovalConfigAudit.created_at.desc())
            .limit(50)
            .all()
        )
        for item in audit_rows:
            events.append({
                "id": f"CFG-EVT-{item.id}",
                "source": "config_audit",
                "category": "Audit",
                "title": item.action_type.replace("_", " ").title(),
                "description": (
                    f"{item.entity_type} #{item.entity_id or '-'} changed"
                    + (f": {item.new_value}" if item.new_value else "")
                ),
                "status": "Recorded",
                "incident_id": "SYSTEM",
                "incident_category": "System Audit",
                "affected_device": "NerveNet Control Plane",
                "administrator": item.changed_by,
                "administrator_role": "SUPER_ADMIN",
                "decision": item.action_type,
                "reason": item.old_value,
                "timestamp": item.created_at,
            })

    events.sort(
        key=lambda row: row["timestamp"].isoformat() if row["timestamp"] else "",
        reverse=True,
    )

    return events[:bounded_limit]
