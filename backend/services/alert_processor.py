from backend.schemas import AlertmanagerAlert


def normalize_alert(alert: AlertmanagerAlert) -> dict:
    """Convert an incoming alert into a consistent format."""

    labels = alert.labels or {}
    annotations = alert.annotations or {}

    alert_name = labels.get("alertname", "Unknown alert")

    affected_device = (
        labels.get("device")
        or labels.get("instance")
        or labels.get("host")
        or "Unknown device"
    )

    alert_type = labels.get("alert_type") or alert_name

    severity = labels.get("severity", "unknown").lower()

    summary = annotations.get(
        "summary",
        f"{alert_name} detected on {affected_device}"
    )

    evidence = annotations.get(
        "description",
        "No additional diagnostic information available."
    )

    return {
        "alert_name": alert_name,
        "affected_device": affected_device,
        "alert_type": alert_type,
        "severity": severity,
        "status": alert.status.lower(),
        "summary": summary,
        "evidence": evidence,
        "fingerprint": alert.fingerprint,
        "first_seen": alert.starts_at,
        "last_seen": alert.ends_at
    }