import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AutomationControl, ApprovalConfigAudit
from backend.services.auth_security import (
    get_current_user,
    require_roles
)

router = APIRouter(
    prefix="/automation",
    tags=["Automation Control"]
)


class PauseRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


def get_control(db: Session):
    return (
        db.query(AutomationControl)
        .filter(AutomationControl.id == 1)
        .first()
    )


# Check automation status
@router.get("/status")
def automation_status(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    control = get_control(db)

    return {
        "is_paused": control.is_paused if control else False,
        "pause_reason": control.pause_reason if control else None,
        "updated_by": control.updated_by if control else None,
        "updated_at": control.updated_at if control else None
    }


# Pause automation - Super Admin only
@router.post("/pause")
def pause_automation(
    payload: PauseRequest,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("SUPER_ADMIN"))
):
    control = get_control(db)

    if control is None:
        control = AutomationControl(id=1, is_paused=False)
        db.add(control)
        db.flush()

    old_value = {
        "is_paused": control.is_paused,
        "pause_reason": control.pause_reason
    }

    control.is_paused = True
    control.pause_reason = payload.reason.strip()
    control.updated_by = admin.username
    control.updated_at = datetime.utcnow()

    db.add(ApprovalConfigAudit(
        changed_by=admin.username,
        action_type="AUTOMATION_PAUSED",
        entity_type="AUTOMATION_CONTROL",
        entity_id=control.id,
        old_value=json.dumps(old_value),
        new_value=json.dumps({
            "is_paused": True,
            "pause_reason": control.pause_reason
        })
    ))

    db.commit()
    db.refresh(control)

    return {
        "message": "Automation paused successfully.",
        "is_paused": control.is_paused,
        "pause_reason": control.pause_reason,
        "updated_by": control.updated_by
    }


# Resume automation - Super Admin only
@router.post("/resume")
def resume_automation(
    db: Session = Depends(get_db),
    admin=Depends(require_roles("SUPER_ADMIN"))
):
    control = get_control(db)

    if control is None:
        control = AutomationControl(id=1, is_paused=False)
        db.add(control)
        db.flush()

    old_value = {
        "is_paused": control.is_paused,
        "pause_reason": control.pause_reason
    }

    control.is_paused = False
    control.pause_reason = None
    control.updated_by = admin.username
    control.updated_at = datetime.utcnow()

    db.add(ApprovalConfigAudit(
        changed_by=admin.username,
        action_type="AUTOMATION_RESUMED",
        entity_type="AUTOMATION_CONTROL",
        entity_id=control.id,
        old_value=json.dumps(old_value),
        new_value=json.dumps({
            "is_paused": False,
            "pause_reason": None
        })
    ))

    db.commit()
    db.refresh(control)

    return {
        "message": "Automation resumed successfully.",
        "is_paused": control.is_paused,
        "updated_by": control.updated_by
    }