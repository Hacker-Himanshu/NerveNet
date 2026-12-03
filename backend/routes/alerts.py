from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.schemas import AlertmanagerWebhook
from backend.services.alert_processor import normalize_alert
from backend.services.incident_manager import create_or_update_incident


router = APIRouter(
    prefix="/alerts",
    tags=["Alerts"]
)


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