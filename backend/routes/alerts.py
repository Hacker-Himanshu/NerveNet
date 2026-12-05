from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.schemas import AlertmanagerWebhook
from backend.services.alert_processor import normalize_alert
from backend.services.auth_security import get_current_user, require_roles
from backend.services.incident_manager import create_or_update_incident
from backend.services.lab_scenarios import (
    NETWORK_LAB_SCENARIOS,
    build_lab_alert,
)


router = APIRouter(
    prefix="/alerts",
    tags=["Alerts"]
)


@router.get("/lab-scenarios")
def list_lab_scenarios(current_user=Depends(get_current_user)):
    """List the 6 Network-Lab fault scenarios supported by NerveNet."""
    return [
        {
            "scenario_id": item["scenario_id"],
            "problem_number": item["problem_number"],
            "title": item["title"],
            "device": item["device"],
            "alert_type": item["alert_type"],
            "severity": item["severity"],
            "runbook_id": item["runbook_id"],
            "summary": item["summary"],
        }
        for item in NETWORK_LAB_SCENARIOS
    ]


@router.post("/lab-scenarios/{scenario_id}/trigger")
def trigger_lab_scenario(
    scenario_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles("NETWORK_ADMINISTRATOR", "SUPER_ADMIN")
    ),
):
    """Ingest a Network-Lab scenario through the real alert-processing pipeline."""
    scenario = next(
        (item for item in NETWORK_LAB_SCENARIOS if item["scenario_id"] == scenario_id),
        None,
    )
    if scenario is None:
        raise HTTPException(status_code=404, detail="Lab scenario not found.")

    alert = build_lab_alert(scenario)
    alert_data = normalize_alert(alert)
    incident = create_or_update_incident(db=db, alert_data=alert_data)

    return {
        "message": f"Network-Lab scenario '{scenario['title']}' processed via alert pipeline.",
        "triggered_by": current_user.username,
        "incident_id": incident.incident_code,
        "summary": incident.summary,
        "affected_device": incident.affected_device,
        "incident_category": incident.incident_category,
        "proposed_runbook": incident.proposed_runbook,
        "status": incident.status,
        "repeat_count": incident.repeat_count,
    }


@router.post("/webhook")
async def receive_alert(
    payload: AlertmanagerWebhook,
    db: Session = Depends(get_db)
):
    results = []

    for alert in payload.alerts:

        alert_data = normalize_alert(alert)

        try:
            incident = create_or_update_incident(
                db=db,
                alert_data=alert_data
            )

        except ValueError as error:
            raise HTTPException(
                status_code=422,
                detail=str(error)
            )

        if incident is None:
            results.append({
                "result": "ignored",
                "reason": "No matching incident found for resolved alert"
            })
            continue

        results.append({
            "incident_id": incident.incident_code,
            "summary": incident.summary,
            "affected_device": incident.affected_device,
            "status": incident.status,
            "repeat_count": incident.repeat_count
        })

    return {
        "message": "Alert processing completed",
        "alerts_received": len(payload.alerts),
        "incidents": results
    }