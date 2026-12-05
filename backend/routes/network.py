from pathlib import Path

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AutomationControl, Incident
from backend.services.auth_security import get_current_user


router = APIRouter(
    prefix="/network",
    tags=["Network Lab"],
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent


def _infer_device_icon(device_name: str) -> str:
    lowered = device_name.lower()
    if "rtr" in lowered or "router" in lowered:
        return "router"
    if "vpn" in lowered:
        return "vpn"
    if "srv" in lowered or "server" in lowered:
        return "server"
    if "host" in lowered or "pc" in lowered or "client" in lowered or "endpoint" in lowered:
        return "endpoint"
    return "switch"


def _infer_device_type(device_name: str) -> str:
    icon = _infer_device_icon(device_name)
    mapping = {
        "router": "NETWORK ROUTER",
        "switch": "NETWORK SWITCH",
        "vpn": "VPN GATEWAY",
        "server": "SERVER NODE",
        "endpoint": "ENDPOINT / LAB NODE",
    }
    return mapping.get(icon, "NETWORK DEVICE")


@router.get("/topology")
def get_network_topology(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    incidents = (
        db.query(Incident)
        .order_by(Incident.updated_at.desc())
        .all()
    )

    control = (
        db.query(AutomationControl)
        .filter(AutomationControl.id == 1)
        .first()
    )

    containerlab_present = (ROOT_DIR / "topology.clab.yml").exists()
    topology_data_present = (ROOT_DIR / "clab-nervnet-lab" / "topology-data.json").exists()
    live_telemetry_connected = containerlab_present and topology_data_present

    devices_by_name: dict[str, list[Incident]] = {}
    for inc in incidents:
        device_name = (inc.affected_device or "").strip()
        if not device_name:
            continue
        devices_by_name.setdefault(device_name, []).append(inc)

    devices: list[dict] = []
    edges: list[dict] = []

    incident_count = 0
    affected_count = 0
    resolved_count = 0

    for device_name, dev_incidents in sorted(devices_by_name.items()):
        active_incidents = [i for i in dev_incidents if i.status != "Resolved"]
        latest = dev_incidents[0]

        has_critical_or_attention = any(
            i.status in {
                "Needs attention",
                "NEEDS_ATTENTION",
                "RECOVERY_FAILED",
                "Rejected",
                "New",
                "Waiting for approval",
                "Investigating",
            }
            or i.incident_category == "Critical"
            for i in active_incidents
        )

        if active_incidents and has_critical_or_attention:
            device_status = "INCIDENT"
            incident_count += 1
        elif active_incidents:
            device_status = "AFFECTED"
            affected_count += 1
        else:
            device_status = "RESOLVED"
            resolved_count += 1

        devices.append({
            "id": device_name,
            "label": device_name,
            "device_type": _infer_device_type(device_name),
            "icon": _infer_device_icon(device_name),
            "status": device_status,
            "telemetry_available": live_telemetry_connected,
            "active_incident_count": len(active_incidents),
            "total_incident_count": len(dev_incidents),
            "latest_incident_id": latest.incident_code,
            "latest_incident_summary": latest.summary,
            "latest_incident_status": latest.status,
            "latest_severity": latest.severity,
            "latest_alert_type": latest.alert_type,
            "last_seen": latest.last_seen,
            "incidents": [
                {
                    "incident_id": i.incident_code,
                    "summary": i.summary,
                    "status": i.status,
                    "severity": i.severity,
                    "incident_category": i.incident_category,
                }
                for i in dev_incidents[:5]
            ],
        })

        edges.append({
            "id": f"core-{device_name}",
            "source": "nervenet-core-gateway",
            "target": device_name,
            "status": device_status,
        })

    unavailable_probes = []
    if not containerlab_present:
        unavailable_probes.append("Containerlab topology file (topology.clab.yml) is not present on this host.")
    if not topology_data_present:
        unavailable_probes.append("Live Containerlab node telemetry (clab-nervnet-lab/topology-data.json) is unavailable.")
    unavailable_probes.append("Direct ICMP/SNMP device polling is not connected; device status is derived from NerveNet incident records.")

    return {
        "monitoring_mode": "INCIDENT_DERIVED" if not live_telemetry_connected else "LIVE_TELEMETRY",
        "live_telemetry_connected": live_telemetry_connected,
        "automation_paused": control.is_paused if control else True,
        "gateway": {
            "id": "nervenet-core-gateway",
            "label": "NerveNet Control Plane",
            "device_type": "MONITORING HUB",
            "icon": "router",
            "status": "PAUSED" if (control and control.is_paused) else "ACTIVE",
        },
        "devices": devices,
        "edges": edges,
        "summary": {
            "total_devices": len(devices),
            "incident_devices": incident_count,
            "affected_devices": affected_count,
            "resolved_devices": resolved_count,
        },
        "unavailable_probes": unavailable_probes,
    }
