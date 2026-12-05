from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import EmergencyRecoveryLog, RecoveryKnowledgeBase
from backend.services.auth_security import get_current_user


router = APIRouter(
    prefix="/emergency-recovery",
    tags=["Autonomous Emergency Recovery"],
)


def serialize_recovery_log(log: EmergencyRecoveryLog) -> dict:
    return {
        "recovery_id": log.id,
        "approval_request_id": log.approval_request_id,
        "incident_id": log.incident_code,
        "trigger_reason": log.trigger_reason,
        "ai_analysis": log.ai_analysis,
        "kb_procedure_code": log.kb_procedure_code,
        "kb_procedure_name": log.kb_procedure_name,
        "is_safe_preapproved": log.is_safe_preapproved,
        "recovery_status": log.recovery_status,
        "execution_mode": log.execution_mode,
        "execution_details": log.execution_details,
        "verification_passed": log.verification_passed,
        "verification_details": log.verification_details,
        "emergency_notified": log.emergency_notified,
        "created_at": log.created_at,
    }


@router.get("/knowledge-base")
def get_recovery_knowledge_base(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    rows = (
        db.query(RecoveryKnowledgeBase)
        .filter(RecoveryKnowledgeBase.is_active.is_(True))
        .order_by(RecoveryKnowledgeBase.id)
        .all()
    )

    return [
        {
            "id": row.id,
            "procedure_code": row.procedure_code,
            "title": row.title,
            "incident_types": [
                item.strip() for item in row.incident_types.split(",") if item.strip()
            ],
            "runbook_id": row.runbook_id,
            "description": row.description,
            "recovery_steps": row.recovery_steps,
            "verification_checks": row.verification_checks,
            "risk_classification": row.risk_classification,
            "is_safe": row.is_safe,
            "is_tested": row.is_tested,
            "is_pre_approved": row.is_pre_approved,
            "eligible_for_autonomous_recovery": (
                row.is_safe and row.is_tested and row.is_pre_approved
            ),
        }
        for row in rows
    ]


@router.get("/logs")
def get_emergency_recovery_logs(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    bounded_limit = max(1, min(limit, 200))
    rows = (
        db.query(EmergencyRecoveryLog)
        .order_by(EmergencyRecoveryLog.created_at.desc())
        .limit(bounded_limit)
        .all()
    )
    return [serialize_recovery_log(row) for row in rows]
