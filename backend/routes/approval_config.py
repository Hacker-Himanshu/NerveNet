
import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import (
    ApprovalLevel,
    ApprovalConfigAudit
)
from backend.schemas import ApprovalLevelUpdate
from backend.services.auth_security import require_roles


router = APIRouter(
    prefix="/approvals/config",
    tags=["Approval Configuration"]
)

ALLOWED_ROLES = {
    "NETWORK_OPERATOR",
    "SENIOR_NETWORK_ENGINEER",
    "NETWORK_ADMINISTRATOR",
    "SUPER_ADMIN"
}


# =====================================================
# GET APPROVAL CONFIGURATION
# =====================================================

@router.get("/levels")
def get_approval_configuration(
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("SUPER_ADMIN"))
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
            "approval_timeout_minutes":
                level.approval_timeout_minutes,
            "is_active": level.is_active
        }
        for level in levels
    ]


# =====================================================
# UPDATE APPROVAL CONFIGURATION
# =====================================================

@router.put("/levels/{level_number}")
def update_approval_configuration(
    level_number: int,
    payload: ApprovalLevelUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("SUPER_ADMIN"))
):
    level = (
        db.query(ApprovalLevel)
        .filter(ApprovalLevel.level_number == level_number)
        .first()
    )

    if level is None:
        raise HTTPException(
            status_code=404,
            detail="Approval level not found"
        )

    changes = payload.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(
            status_code=422,
            detail="No configuration changes supplied"
        )

    for field in ("level_name", "assigned_role"):
        if field in changes and changes[field] is None:
            raise HTTPException(
                status_code=422,
                detail=f"{field} cannot be null"
            )

    if "assigned_role" in changes:
        new_role = changes["assigned_role"]

        if new_role not in ALLOWED_ROLES:
            raise HTTPException(
                status_code=422,
                detail="Unsupported administrator role"
            )

        duplicate = (
            db.query(ApprovalLevel)
            .filter(
                ApprovalLevel.assigned_role == new_role,
                ApprovalLevel.level_number != level_number
            )
            .first()
        )

        if duplicate is not None:
            raise HTTPException(
                status_code=409,
                detail="This role is already assigned to another level"
            )

    old_values = {
        field: getattr(level, field)
        for field in changes
    }

    try:
        for field, value in changes.items():
            setattr(level, field, value)

        db.add(ApprovalConfigAudit(
            changed_by=current_user.username,
            action_type="APPROVAL_LEVEL_UPDATED",
            entity_type="APPROVAL_LEVEL",
            entity_id=level.id,
            old_value=json.dumps(old_values),
            new_value=json.dumps(changes)
        ))

        db.commit()
        db.refresh(level)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Approval configuration updated successfully",
        "changed_by": current_user.username,
        "level_number": level.level_number,
        "level_name": level.level_name,
        "assigned_role": level.assigned_role,
        "approval_timeout_minutes":
            level.approval_timeout_minutes,
        "is_active": level.is_active
    }
@router.get("/audit")
def get_approval_configuration_audit(
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("SUPER_ADMIN"))
):
    records = (
        db.query(ApprovalConfigAudit)
        .order_by(ApprovalConfigAudit.created_at.desc())
        .limit(100)
        .all()
    )

    return [
        {
            "audit_id": record.id,
            "changed_by": record.changed_by,
            "action_type": record.action_type,
            "entity_type": record.entity_type,
            "entity_id": record.entity_id,
            "old_value": record.old_value,
            "new_value": record.new_value,
            "created_at": record.created_at
        }
        for record in records
    ]