import json
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import IncidentRule, ApprovalConfigAudit
from backend.services.auth_security import get_current_user, require_roles


router = APIRouter(
    prefix="/incident-rules",
    tags=["Incident Rules"]
)


# -----------------------------
# REQUEST AND RESPONSE SCHEMAS
# -----------------------------

class IncidentRuleCreate(BaseModel):
    incident_type: str = Field(min_length=2, max_length=100)
    incident_description: str = Field(min_length=5)
    incident_category: Literal["Non-Critical", "Critical"]
    severity: str
    risk_level: str
    approval_type: Literal[
        "AI_AUTO_APPROVAL",
        "HUMAN_APPROVAL_REQUIRED"
    ]
    recommended_action: str | None = None
    runbook_id: str | None = None
    automatic_execution_enabled: bool = False
    is_active: bool = True

    model_config = ConfigDict(extra="forbid")


class IncidentRuleUpdate(BaseModel):
    incident_type: str | None = None
    incident_description: str | None = None
    incident_category: Literal["Non-Critical", "Critical"] | None = None
    severity: str | None = None
    risk_level: str | None = None
    approval_type: Literal[
        "AI_AUTO_APPROVAL",
        "HUMAN_APPROVAL_REQUIRED"
    ] | None = None
    recommended_action: str | None = None
    runbook_id: str | None = None
    automatic_execution_enabled: bool | None = None
    is_active: bool | None = None

    model_config = ConfigDict(extra="forbid")


class IncidentRuleOut(BaseModel):
    id: int
    incident_type: str
    incident_description: str
    incident_category: str
    severity: str
    risk_level: str
    approval_type: str
    recommended_action: str | None
    runbook_id: str | None
    automatic_execution_enabled: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# -----------------------------
# SAFETY VALIDATION
# -----------------------------

def validate_policy(data: dict):
    if data["approval_type"] == "AI_AUTO_APPROVAL":
        if data["incident_category"] != "Non-Critical":
            raise HTTPException(
                status_code=422,
                detail="AI auto-approval is permitted only for Non-Critical incidents."
            )

    if data["automatic_execution_enabled"]:
        if (
            data["incident_category"] != "Non-Critical"
            or data["approval_type"] != "AI_AUTO_APPROVAL"
            or not data.get("runbook_id")
        ):
            raise HTTPException(
                status_code=422,
                detail=(
                    "Automatic execution requires a Non-Critical incident, "
                    "AI_AUTO_APPROVAL and a runbook ID."
                )
            )


# -----------------------------
# GET ALL INCIDENT RULES
# -----------------------------

@router.get("", response_model=list[IncidentRuleOut])
def get_incident_rules(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    query = db.query(IncidentRule)

    if not include_inactive:
        query = query.filter(IncidentRule.is_active.is_(True))

    return query.order_by(IncidentRule.id).all()


# -----------------------------
# CREATE INCIDENT RULE
# SUPER ADMIN ONLY
# -----------------------------

@router.post("", response_model=IncidentRuleOut)
def create_incident_rule(
    payload: IncidentRuleCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("SUPER_ADMIN"))
):
    data = payload.model_dump()
    validate_policy(data)

    rule = IncidentRule(**data)
    db.add(rule)
    db.flush()

    audit = ApprovalConfigAudit(
        changed_by=admin.username,
        action_type="INCIDENT_RULE_CREATED",
        entity_type="INCIDENT_RULE",
        entity_id=rule.id,
        old_value=None,
        new_value=json.dumps(data)
    )

    db.add(audit)
    db.commit()
    db.refresh(rule)

    return rule


# -----------------------------
# UPDATE INCIDENT RULE
# SUPER ADMIN ONLY
# -----------------------------

@router.put("/{rule_id}", response_model=IncidentRuleOut)
def update_incident_rule(
    rule_id: int,
    payload: IncidentRuleUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_roles("SUPER_ADMIN"))
):
    rule = db.query(IncidentRule).filter(
        IncidentRule.id == rule_id
    ).first()

    if not rule:
        raise HTTPException(
            status_code=404,
            detail="Incident rule not found."
        )

    changes = payload.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(
            status_code=400,
            detail="No changes provided."
        )

    current_data = {
        "incident_type": rule.incident_type,
        "incident_description": rule.incident_description,
        "incident_category": rule.incident_category,
        "severity": rule.severity,
        "risk_level": rule.risk_level,
        "approval_type": rule.approval_type,
        "recommended_action": rule.recommended_action,
        "runbook_id": rule.runbook_id,
        "automatic_execution_enabled": rule.automatic_execution_enabled,
        "is_active": rule.is_active
    }

    updated_data = {**current_data, **changes}

    required_fields = [
        "incident_type",
        "incident_description",
        "incident_category",
        "severity",
        "risk_level",
        "approval_type"
    ]

    if any(updated_data[field] is None for field in required_fields):
        raise HTTPException(
            status_code=422,
            detail="Required incident rule fields cannot be null."
        )

    validate_policy(updated_data)

    old_values = {
        field: current_data[field]
        for field in changes
    }

    for field, value in changes.items():
        setattr(rule, field, value)

    rule.updated_at = datetime.utcnow()

    audit = ApprovalConfigAudit(
        changed_by=admin.username,
        action_type="INCIDENT_RULE_UPDATED",
        entity_type="INCIDENT_RULE",
        entity_id=rule.id,
        old_value=json.dumps(old_values),
        new_value=json.dumps(changes)
    )

    db.add(audit)
    db.commit()
    db.refresh(rule)

    return rule