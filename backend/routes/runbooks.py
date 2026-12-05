from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import (
    ApprovalRequest,
    AutomationControl,
    Incident,
    IncidentHistory,
    IncidentRule,
    RunbookExecution,
)
from backend.services.auth_security import get_current_user, require_roles
from backend.services.automation_guard import ensure_automatic_execution_allowed
from backend.services.incident_classifier import normalize_type
from backend.services.runbook_loader import load_yaml_runbooks


router = APIRouter(
    prefix="/runbooks",
    tags=["Runbooks"],
)


class RunbookExecuteRequest(BaseModel):
    incident_code: str = Field(min_length=3, max_length=50)
    confirm_simulation: bool = True

    model_config = ConfigDict(extra="forbid")


def _build_runbook_catalog(db: Session) -> list[dict]:
    yaml_runbooks = load_yaml_runbooks()
    rules = (
        db.query(IncidentRule)
        .filter(IncidentRule.is_active.is_(True))
        .order_by(IncidentRule.id)
        .all()
    )

    catalog: list[dict] = []
    covered_rule_ids: set[int] = set()

    for rb in yaml_runbooks:
        rb_types_norm = {normalize_type(t) for t in rb["associated_incident_types"]}
        matching_rules = [
            rule for rule in rules
            if rule.runbook_id == rb["id"]
            or normalize_type(rule.incident_type) in rb_types_norm
            or any(t and t in normalize_type(rule.incident_type) for t in rb_types_norm)
        ]

        associated_types = list(rb["associated_incident_types"])
        for rule in matching_rules:
            covered_rule_ids.add(rule.id)
            if rule.incident_type not in associated_types:
                associated_types.append(rule.incident_type)

        rb_copy = dict(rb)
        rb_copy["associated_incident_types"] = associated_types
        catalog.append(rb_copy)

    # Include active rule-defined runbooks that do not yet have a dedicated YAML file.
    by_runbook_id: dict[str, list[IncidentRule]] = {}
    for rule in rules:
        if not rule.runbook_id:
            continue
        if any(item["id"] == rule.runbook_id for item in catalog):
            continue
        by_runbook_id.setdefault(rule.runbook_id, []).append(rule)

    for runbook_id, group_rules in by_runbook_id.items():
        primary = group_rules[0]
        is_safe = (
            primary.incident_category == "Non-Critical"
            and primary.approval_type == "AI_AUTO_APPROVAL"
            and primary.automatic_execution_enabled
        )
        catalog.append({
            "id": runbook_id,
            "name": runbook_id.replace("_", " ").title(),
            "version": "1.0",
            "status": "active" if primary.is_active else "inactive",
            "source": "incident_rule_policy",
            "file_name": None,
            "description": primary.incident_description,
            "associated_incident_types": [r.incident_type for r in group_rules],
            "incident_category": primary.incident_category,
            "risk_level": primary.risk_level,
            "safety_classification": "Safe" if is_safe else "Restricted",
            "approval_required": primary.approval_type == "HUMAN_APPROVAL_REQUIRED",
            "approval_required_for": ["high", "critical"]
            if primary.approval_type == "HUMAN_APPROVAL_REQUIRED"
            else [],
            "automatic_execution_allowed": is_safe,
            "automatic_execution_risk_levels": ["low"] if is_safe else [],
            "human_verification_required": True,
            "required_evidence": ["affected_device", "alert_type", "evidence"],
            "prechecks": [
                "Verify affected device identity and latest alert evidence.",
                "Confirm incident classification and approval policy.",
                "Confirm global automation status is not paused.",
            ],
            "steps": [
                "Inspect incident evidence and affected device.",
                primary.recommended_action or "Review recommended diagnostic action.",
                "Enforce pre-repair human approval gate when required.",
                "Execute policy-controlled diagnostic simulation.",
                "Require independent post-repair verification via execution-outcome.",
            ],
            "verification_checks": [
                "Confirm service/link operational status independently.",
                "Record execution verification outcome on the incident.",
            ],
            "rollback_instructions": (
                "No live device configuration is modified by this simulated policy "
                "runbook. Stop and escalate if verification fails."
            ),
            "escalation_rules": [
                "Missing approval or expired deadline: escalate through 4-level hierarchy.",
                "Verification failed: transition incident to Needs attention.",
            ],
            "policy_validated": True,
            "policy_validation_message": "Derived from active database incident rule.",
            "executor_mode": "SIMULATED_EXECUTION",
            "executor_note": (
                "Policy-defined runbook without a live device executor. Execution runs a "
                "safe simulation after all backend authorization and approval checks pass."
            ),
        })

    return catalog


@router.get("")
def list_runbooks(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return _build_runbook_catalog(db)


@router.get("/executions")
def list_runbook_executions(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    bounded_limit = max(1, min(limit, 200))
    rows = (
        db.query(RunbookExecution)
        .order_by(RunbookExecution.created_at.desc())
        .limit(bounded_limit)
        .all()
    )

    return [
        {
            "execution_id": row.id,
            "runbook_id": row.runbook_id,
            "runbook_name": row.runbook_name,
            "incident_id": row.incident_code,
            "affected_device": row.affected_device,
            "executed_by": row.executed_by,
            "executed_role": row.executed_role,
            "execution_mode": row.execution_mode,
            "execution_status": row.execution_status,
            "safety_checks_passed": row.safety_checks_passed,
            "verification_status": row.verification_status,
            "summary": row.summary,
            "details": row.details,
            "created_at": row.created_at,
        }
        for row in rows
    ]


@router.post("/{runbook_id}/execute")
def execute_runbook(
    runbook_id: str,
    payload: RunbookExecuteRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(
            "NETWORK_OPERATOR",
            "SENIOR_NETWORK_ENGINEER",
            "NETWORK_ADMINISTRATOR",
            "SUPER_ADMIN",
        )
    ),
):
    catalog = _build_runbook_catalog(db)
    runbook = next((item for item in catalog if item["id"] == runbook_id), None)

    if runbook is None:
        raise HTTPException(
            status_code=404,
            detail=f"Runbook '{runbook_id}' not found.",
        )

    if not runbook["policy_validated"]:
        raise HTTPException(
            status_code=422,
            detail=f"Runbook safety validation failed: {runbook['policy_validation_message']}",
        )

    incident = (
        db.query(Incident)
        .filter(Incident.incident_code == payload.incident_code)
        .first()
    )

    if incident is None:
        raise HTTPException(
            status_code=404,
            detail="Incident not found.",
        )

    # Check global automation kill-switch (fail-closed).
    control = (
        db.query(AutomationControl)
        .filter(AutomationControl.id == 1)
        .first()
    )
    if control is None:
        raise HTTPException(
            status_code=423,
            detail="Automation has not been explicitly enabled by a Super Admin.",
        )
    if control.is_paused:
        raise HTTPException(
            status_code=423,
            detail=f"Automation is paused: {control.pause_reason}",
        )

    # Validate runbook compatibility with the incident's proposed runbook.
    if incident.proposed_runbook and incident.proposed_runbook != runbook_id:
        rb_types_norm = {normalize_type(t) for t in runbook["associated_incident_types"]}
        incident_type_norm = normalize_type(incident.alert_type or "")
        if not (runbook["source"] == "yaml_runbook" and incident_type_norm in rb_types_norm):
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Incident {incident.incident_code} is assigned runbook "
                    f"'{incident.proposed_runbook}', not '{runbook_id}'."
                ),
            )

    if not incident.evidence or not incident.affected_device:
        raise HTTPException(
            status_code=422,
            detail="Required incident evidence or affected device is missing.",
        )

    # Enforce approval & category policy gates.
    requires_human_approval = (
        incident.incident_category != "Non-Critical"
        or incident.approval_type != "AI_AUTO_APPROVAL"
        or runbook["approval_required"]
    )

    if requires_human_approval:
        if incident.status != "Fixing":
            raise HTTPException(
                status_code=409,
                detail=(
                    "Human-approved workflow in 'Fixing' status is required before "
                    f"executing this runbook. Current status: {incident.status}."
                ),
            )

        approved_request = (
            db.query(ApprovalRequest)
            .filter(
                ApprovalRequest.incident_id == incident.id,
                ApprovalRequest.approval_status == "APPROVED",
            )
            .order_by(ApprovalRequest.created_at.desc())
            .first()
        )
        if approved_request is None:
            raise HTTPException(
                status_code=403,
                detail="No approved human authorization exists for this incident.",
            )

        if approved_request.assigned_role != current_user.role:
            raise HTTPException(
                status_code=403,
                detail=(
                    "Only the approving role "
                    f"({approved_request.assigned_role}) may execute this approved runbook."
                ),
            )
    else:
        ensure_automatic_execution_allowed(db, incident)
        if incident.status not in {"New", "Investigating", "Fixing"}:
            raise HTTPException(
                status_code=409,
                detail=f"Incident status '{incident.status}' is not eligible for execution.",
            )
        if incident.status in {"New", "Investigating"}:
            incident.status = "Fixing"

    now = datetime.utcnow()
    summary = (
        f"Simulated execution of '{runbook['name']}' ({runbook_id}) completed for "
        f"{incident.incident_code} on {incident.affected_device}."
    )
    details = (
        f"Executed by {current_user.username} ({current_user.role}) in "
        "SIMULATED_EXECUTION mode. No live network device configuration was altered. "
        "Independent post-repair verification via /execution-outcome is required "
        "before resolving the incident."
    )

    execution = RunbookExecution(
        runbook_id=runbook_id,
        runbook_name=runbook["name"],
        incident_id=incident.id,
        incident_code=incident.incident_code,
        affected_device=incident.affected_device,
        executed_by=current_user.username,
        executed_role=current_user.role,
        execution_mode="SIMULATED_EXECUTION",
        execution_status="SIMULATED_COMPLETED",
        safety_checks_passed=True,
        verification_status="PENDING_VERIFICATION",
        summary=summary,
        details=details,
        created_at=now,
    )
    db.add(execution)

    incident.updated_at = now
    db.add(
        IncidentHistory(
            incident_id=incident.id,
            event_type="runbook_simulated_execution",
            details=f"{summary} {details}",
            created_at=now,
        )
    )

    db.commit()
    db.refresh(execution)

    return {
        "execution_id": execution.id,
        "runbook_id": execution.runbook_id,
        "runbook_name": execution.runbook_name,
        "incident_id": incident.incident_code,
        "incident_status": incident.status,
        "execution_mode": execution.execution_mode,
        "execution_status": execution.execution_status,
        "safety_checks_passed": True,
        "verification_required": True,
        "message": summary,
        "details": details,
        "created_at": execution.created_at,
    }
