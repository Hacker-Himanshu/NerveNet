from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.models import AutomationControl


def ensure_automatic_execution_allowed(
    db: Session,
    incident
):
    # Check incident policy
    if not incident.automatic_execution_enabled:
        raise HTTPException(
            status_code=403,
            detail="Automatic execution is not permitted for this incident."
        )

    if incident.incident_category != "Non-Critical":
        raise HTTPException(
            status_code=403,
            detail="Automatic execution is restricted to Non-Critical incidents."
        )

    if incident.approval_type != "AI_AUTO_APPROVAL":
        raise HTTPException(
            status_code=403,
            detail="Incident requires human approval."
        )

    if not incident.proposed_runbook:
        raise HTTPException(
            status_code=403,
            detail="No approved runbook is assigned."
        )

    # Check global automation control
    control = (
        db.query(AutomationControl)
        .filter(AutomationControl.id == 1)
        .first()
    )

    # Fail closed unless a Super Admin has explicitly resumed automation.
    if control is None:
        raise HTTPException(
            status_code=423,
            detail="Automation has not been explicitly enabled."
        )

    if control.is_paused:
        raise HTTPException(
            status_code=423,
            detail=f"Automation is paused: {control.pause_reason}"
        )

    return True