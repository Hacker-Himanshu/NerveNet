from datetime import datetime
from sqlalchemy.orm import Session

from backend.models import (
    ApprovalHistory,
    ApprovalNotification,
    ApprovalRequest,
    AutomationControl,
    EmergencyRecoveryLog,
    Incident,
    IncidentHistory,
    RecoveryKnowledgeBase,
    RunbookExecution,
)
from backend.services.gemini_analyzer import (
    analyze_incident_with_gemini,
    is_gemini_configured,
)
from backend.services.incident_classifier import normalize_type


DEFAULT_RECOVERY_KB = [
    {
        "procedure_code": "KB-LINK-SAFE-RECOVERY",
        "title": "Pre-Approved Interface Link Bounce & Peer Reachability Verification",
        "incident_types": "NETWORK_LINK_DOWN,DEVICE_DISCONNECTED,NetworkLinkDown,LINK_DOWN",
        "runbook_id": "link_down_repair",
        "description": (
            "Non-destructive recovery procedure for single-interface link-down events. "
            "Captures interface counters, brings administrative link up, and verifies peer ICMP reachability."
        ),
        "recovery_steps": (
            "1. Snapshot interface status and counters. "
            "2. Restore administrative link state without altering routing tables. "
            "3. Verify peer reachability and zero interface CRC/drop growth."
        ),
        "verification_checks": (
            "Confirm interface operational status is UP and peer ping succeeds with 0% loss."
        ),
        "risk_classification": "SAFE",
        "is_safe": True,
        "is_tested": True,
        "is_pre_approved": True,
        "is_active": True,
    },
    {
        "procedure_code": "KB-DNS-SAFE-RESTART",
        "title": "Pre-Approved DNS Resolver Service Restart",
        "incident_types": "DNS_RESOLUTION_FAILURE",
        "runbook_id": "dns_failure_recovery",
        "description": (
            "Safe, isolated restart of the DNS resolver daemon (dnsmasq) while preserving "
            "existing zone records and host network configuration."
        ),
        "recovery_steps": (
            "1. Confirm underlying IP link is UP. "
            "2. Restart resolver daemon using validated config. "
            "3. Verify port 53 UDP/TCP A-record resolution."
        ),
        "verification_checks": (
            "Confirm dig A-record query returns expected IP without timeout."
        ),
        "risk_classification": "SAFE",
        "is_safe": True,
        "is_tested": True,
        "is_pre_approved": True,
        "is_active": True,
    },
    {
        "procedure_code": "KB-IP-SAFE-RESTORE",
        "title": "Pre-Approved Interface IP & Subnet Restoration",
        "incident_types": "INCORRECT_IP_CONFIG",
        "runbook_id": "incorrect_ip_recovery",
        "description": (
            "Restores the previously verified static IP/subnet assignment on an isolated "
            "lab or edge interface after checking for address conflicts."
        ),
        "recovery_steps": (
            "1. Save current address & route state. "
            "2. Verify target IP is free. "
            "3. Restore approved subnet IP and verify gateway ping."
        ),
        "verification_checks": (
            "Confirm interface IP matches approved prefix and server ping passes."
        ),
        "risk_classification": "SAFE",
        "is_safe": True,
        "is_tested": True,
        "is_pre_approved": True,
        "is_active": True,
    },
    {
        "procedure_code": "KB-LATENCY-NETEM-CLEAR",
        "title": "Pre-Approved Traffic-Control (netem) Latency Cleanup",
        "incident_types": "LATENCY_PACKET_LOSS",
        "runbook_id": "latency_packet_loss_recovery",
        "description": (
            "Safely removes temporary netem delay/loss queueing rules on the affected "
            "interface without disturbing base routing or firewall rules."
        ),
        "recovery_steps": (
            "1. Inspect tc qdisc show on affected interface. "
            "2. Remove temporary netem delay/loss rule. "
            "3. Verify RTT baseline and 0% packet loss."
        ),
        "verification_checks": (
            "Confirm ping RTT returns to baseline with 0% packet loss."
        ),
        "risk_classification": "SAFE",
        "is_safe": True,
        "is_tested": True,
        "is_pre_approved": True,
        "is_active": True,
    },
    {
        "procedure_code": "KB-VPN-SAFE-RECONNECT",
        "title": "Pre-Approved WireGuard Tunnel Interface Recovery",
        "incident_types": "VPN_TUNNEL_FAILURE",
        "runbook_id": "vpn_tunnel_recovery",
        "description": (
            "Restores the wg0 WireGuard tunnel interface using existing cryptographic keys "
            "(never rotating or exposing key material) and verifies peer handshake."
        ),
        "recovery_steps": (
            "1. Confirm underlay peer IP reachability. "
            "2. Bring wg0 interface UP without modifying keys. "
            "3. Verify fresh WireGuard handshake and tunnel ping."
        ),
        "verification_checks": (
            "Confirm wg0 UP, fresh handshake timestamp, and 0% tunnel packet loss."
        ),
        "risk_classification": "SAFE",
        "is_safe": True,
        "is_tested": True,
        "is_pre_approved": True,
        "is_active": True,
    },
    {
        "procedure_code": "KB-CORE-TOPOLOGY-BLOCKED",
        "title": "Core Switch Multi-Link Reconfiguration (Restricted — No Autonomous Execution)",
        "incident_types": "UPSTREAM_UNREACHABLE,CORE_SWITCH_ALERT_STORM",
        "runbook_id": "core_switch_alert_storm_recovery",
        "description": (
            "Core switch multi-edge topology reconnection carries high blast-radius and "
            "routing-loop risk. Not pre-approved for unattended autonomous execution."
        ),
        "recovery_steps": (
            "Blocked for autonomous execution. Requires emergency human engineer review."
        ),
        "verification_checks": (
            "Manual topology inspection and staged edge connectivity verification."
        ),
        "risk_classification": "DANGEROUS",
        "is_safe": False,
        "is_tested": True,
        "is_pre_approved": False,
        "is_active": True,
    },
]

DANGEROUS_KEYWORDS = (
    "wipe",
    "delete database",
    "drop table",
    "format disk",
    "credential leak",
    "ransomware",
    "data corruption",
    "firmware flash",
    "factory reset",
)

VERIFICATION_FAILURE_INDICATORS = (
    "physical damage",
    "hardware failure",
    "cable unplugged",
    "fiber cut",
    "verification_fail",
    "recovery_fail",
    "power supply dead",
)


def seed_recovery_knowledge_base(db: Session) -> list[str]:
    """Idempotently seed the Recovery Knowledge Base without modifying existing rows."""
    added: list[str] = []
    for entry in DEFAULT_RECOVERY_KB:
        existing = (
            db.query(RecoveryKnowledgeBase)
            .filter(RecoveryKnowledgeBase.procedure_code == entry["procedure_code"])
            .first()
        )
        if existing is not None:
            continue
        db.add(RecoveryKnowledgeBase(**entry))
        added.append(entry["procedure_code"])

    if added:
        db.commit()
    return added


def _find_matching_kb_procedure(
    db: Session,
    incident: Incident,
) -> RecoveryKnowledgeBase | None:
    entries = (
        db.query(RecoveryKnowledgeBase)
        .filter(RecoveryKnowledgeBase.is_active.is_(True))
        .all()
    )

    alert_key = normalize_type(incident.alert_type or "")
    runbook_key = normalize_type(incident.proposed_runbook or "")

    for entry in entries:
        types = [normalize_type(t) for t in entry.incident_types.split(",") if t.strip()]
        if alert_key and alert_key in types:
            return entry

    if runbook_key:
        for entry in entries:
            if entry.runbook_id and normalize_type(entry.runbook_id) == runbook_key:
                return entry

    return None


def _analyze_incident_safety(
    incident: Incident,
    kb_entry: RecoveryKnowledgeBase | None,
    control: AutomationControl | None,
) -> tuple[bool, str]:
    """Perform AI/policy safety analysis on whether autonomous recovery is safe."""
    text_blob = f"{incident.summary} {incident.evidence or ''} {incident.alert_type or ''}".lower()

    if control is None or control.is_paused:
        reason = (
            f"Global automation is paused ({control.pause_reason})."
            if control and control.is_paused
            else "Global automation control is not enabled."
        )
        return False, f"AI Analysis: Emergency recovery blocked because {reason}"

    if incident.incident_category == "UNKNOWN INCIDENT":
        return (
            False,
            "AI Analysis: Incident classification is UNKNOWN INCIDENT. "
            "No safe pre-approved recovery procedure exists; dangerous operations blocked to protect company data.",
        )

    matched_danger = next((kw for kw in DANGEROUS_KEYWORDS if kw in text_blob), None)
    if matched_danger:
        return (
            False,
            f"AI Analysis: Evidence contains high-risk/data-integrity indicator ('{matched_danger}'). "
            "Autonomous recovery blocked to protect company data and systems.",
        )

    if kb_entry is None:
        return (
            False,
            f"AI Analysis: Searched Recovery Knowledge Base for '{incident.alert_type or 'unknown'}' — "
            "no matching recovery procedure found. Blocking unattended changes and notifying emergency team.",
        )

    if not (kb_entry.is_safe and kb_entry.is_tested and kb_entry.is_pre_approved):
        return (
            False,
            f"AI Analysis: Matched '{kb_entry.procedure_code}' ({kb_entry.title}), "
            f"but classification is '{kb_entry.risk_classification}' (safe={kb_entry.is_safe}, "
            f"pre_approved={kb_entry.is_pre_approved}). Blocked to prevent unsafe infrastructure impact.",
        )

    return (
        True,
        f"AI Analysis: Matched safe, tested, and pre-approved Knowledge Base procedure "
        f"'{kb_entry.procedure_code}' ({kb_entry.title}) for fault '{incident.alert_type}'. "
        "Authorized for autonomous simulated emergency recovery with mandatory post-recovery verification.",
    )


def _run_simulated_verification(incident: Incident, kb_entry: RecoveryKnowledgeBase) -> tuple[bool, str]:
    """Run simulated post-recovery verification checks."""
    evidence_text = f"{incident.summary} {incident.evidence or ''}".lower()
    failure_hit = next(
        (ind for ind in VERIFICATION_FAILURE_INDICATORS if ind in evidence_text),
        None,
    )
    if failure_hit:
        return (
            False,
            f"Verification FAILED (SIMULATED_EMERGENCY_RECOVERY): Detected unresolved physical/hardware "
            f"condition ('{failure_hit}') during post-recovery check ({kb_entry.verification_checks}).",
        )

    return (
        True,
        f"Verification PASSED (SIMULATED_EMERGENCY_RECOVERY): {kb_entry.verification_checks} "
        "All simulated safety and connectivity checks passed.",
    )


def execute_autonomous_emergency_recovery(
    db: Session,
    approval: ApprovalRequest,
    incident: Incident,
    now: datetime,
) -> dict:
    """
    Triggered automatically when all 4 approval hierarchy levels time out.
    Timeout is NEVER treated as human approval.
    """
    seed_recovery_knowledge_base(db)

    control = db.query(AutomationControl).filter(AutomationControl.id == 1).first()
    kb_entry = _find_matching_kb_procedure(db, incident)
    is_safe_to_run, ai_analysis = _analyze_incident_safety(incident, kb_entry, control)

    if is_gemini_configured():
        try:
            gemini_note = analyze_incident_with_gemini(
                incident,
                kb_procedure_code=kb_entry.procedure_code if kb_entry else None,
                timeout_seconds=4.0,
            )
            if gemini_note.get("used_gemini"):
                ai_analysis = (
                    f"{ai_analysis} | Gemini AI ({gemini_note.get('model')}): "
                    f"{gemini_note.get('root_cause')} ({gemini_note.get('recommended_action')})"
                )
        except Exception:
            pass

    db.add(ApprovalHistory(
        approval_request_id=approval.id,
        incident_id=incident.id,
        approval_level=approval.current_level,
        administrator="NerveNet Autonomous Recovery",
        administrator_role="AUTONOMOUS_RECOVERY_ENGINE",
        decision="EMERGENCY_RECOVERY_TRIGGERED",
        comments=(
            "All 4 approval levels timed out (timeout is not treated as approval). "
            + ai_analysis
        ),
        timestamp=now,
    ))

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type="emergency_recovery_activated",
        details=f"All 4 approval levels timed out. {ai_analysis}",
        created_at=now,
    ))

    # Case 1: No safe, tested, pre-approved procedure -> Block & notify emergency team
    if not is_safe_to_run or kb_entry is None:
        approval.approval_status = "NEEDS_ATTENTION"
        approval.completed_at = now
        approval.updated_at = now

        incident.status = "Needs attention"
        incident.result = (
            f"Autonomous Emergency Recovery blocked unsafe/unverified operation. {ai_analysis}"
        )
        incident.updated_at = now

        log = EmergencyRecoveryLog(
            approval_request_id=approval.id,
            incident_id=incident.id,
            incident_code=incident.incident_code,
            trigger_reason="ALL_4_LEVELS_TIMED_OUT",
            ai_analysis=ai_analysis,
            kb_procedure_code=kb_entry.procedure_code if kb_entry else None,
            kb_procedure_name=kb_entry.title if kb_entry else None,
            is_safe_preapproved=False,
            recovery_status="BLOCKED_NEEDS_ATTENTION",
            execution_mode="BLOCKED",
            execution_details=(
                "No safe pre-approved recovery procedure available. Dangerous operations "
                "blocked to protect company data and infrastructure."
            ),
            verification_passed=None,
            verification_details="Execution skipped — emergency human intervention required.",
            emergency_notified=True,
            created_at=now,
        )
        db.add(log)

        db.add(ApprovalHistory(
            approval_request_id=approval.id,
            incident_id=incident.id,
            approval_level=approval.current_level,
            administrator="NerveNet Autonomous Recovery",
            administrator_role="AUTONOMOUS_RECOVERY_ENGINE",
            decision="EMERGENCY_BLOCKED",
            comments="Dangerous/unverified operation blocked. Emergency response team notified.",
            timestamp=now,
        ))

        db.add(IncidentHistory(
            incident_id=incident.id,
            event_type="emergency_recovery_blocked",
            details=(
                "Autonomous Emergency Recovery blocked execution (no safe pre-approved KB procedure). "
                "Emergency response team notified; status set to Needs attention."
            ),
            created_at=now,
        ))

        msg = (
            f"Emergency Intervention Required for {incident.incident_code} ({incident.affected_device}): "
            "All 4 approval levels timed out and no safe pre-approved recovery procedure exists. "
            "Dangerous operations were blocked to protect company data. Status: NEEDS_ATTENTION."
        )
        for role in ("MANAGEMENT_TEAM", "EMERGENCY_RESPONSE_TEAM"):
            db.add(ApprovalNotification(
                approval_request_id=approval.id,
                recipient_role=role,
                notification_type="FINAL_APPROVAL_TIMEOUT",
                message=msg,
                created_at=now,
            ))

        return {
            "recovery_status": "NEEDS_ATTENTION",
            "kb_procedure_code": kb_entry.procedure_code if kb_entry else None,
            "ai_analysis": ai_analysis,
        }

    # Case 2: Safe, tested & pre-approved KB procedure exists -> Execute simulated recovery & verify
    exec_details = (
        f"Executed KB procedure '{kb_entry.procedure_code}' ({kb_entry.title}) in "
        f"SIMULATED_EMERGENCY_RECOVERY mode (no live network device altered). Steps: {kb_entry.recovery_steps}"
    )
    verified, verify_details = _run_simulated_verification(incident, kb_entry)

    if verified:
        recovery_status = "RESOLVED"
        approval.approval_status = "EMERGENCY_RESOLVED"
        incident.status = "Resolved"
        incident.result = (
            f"Autonomous Emergency Recovery succeeded using {kb_entry.procedure_code} "
            f"(SIMULATED_EMERGENCY_RECOVERY). {verify_details}"
        )
        history_decision = "EMERGENCY_RESOLVED"
        inc_event = "emergency_recovery_resolved"
        notif_type = "EMERGENCY_RECOVERY_RESOLVED"
        notif_msg = (
            f"Autonomous Emergency Recovery resolved {incident.incident_code} ({incident.affected_device}) "
            f"after all 4 approval levels timed out using pre-approved KB procedure {kb_entry.procedure_code}."
        )
    else:
        recovery_status = "RECOVERY_FAILED"
        approval.approval_status = "RECOVERY_FAILED"
        incident.status = "RECOVERY_FAILED"
        incident.result = (
            f"Autonomous Emergency Recovery attempted {kb_entry.procedure_code} "
            f"(SIMULATED_EMERGENCY_RECOVERY) but verification failed: {verify_details}"
        )
        history_decision = "RECOVERY_FAILED"
        inc_event = "emergency_recovery_failed"
        notif_type = "EMERGENCY_RECOVERY_FAILED"
        notif_msg = (
            f"Autonomous Emergency Recovery FAILED for {incident.incident_code} ({incident.affected_device}) "
            f"using {kb_entry.procedure_code}. Verification failed — emergency response team intervention required."
        )

    approval.completed_at = now
    approval.updated_at = now
    incident.updated_at = now

    db.add(RunbookExecution(
        runbook_id=kb_entry.runbook_id or kb_entry.procedure_code,
        runbook_name=kb_entry.title,
        incident_id=incident.id,
        incident_code=incident.incident_code,
        affected_device=incident.affected_device,
        executed_by="NerveNet Autonomous Recovery",
        executed_role="AUTONOMOUS_RECOVERY_ENGINE",
        execution_mode="SIMULATED_EMERGENCY_RECOVERY",
        execution_status="SIMULATED_COMPLETED" if verified else "VERIFICATION_FAILED",
        safety_checks_passed=True,
        verification_status="VERIFIED" if verified else "RECOVERY_FAILED",
        summary=exec_details,
        details=verify_details,
        created_at=now,
    ))

    db.add(EmergencyRecoveryLog(
        approval_request_id=approval.id,
        incident_id=incident.id,
        incident_code=incident.incident_code,
        trigger_reason="ALL_4_LEVELS_TIMED_OUT",
        ai_analysis=ai_analysis,
        kb_procedure_code=kb_entry.procedure_code,
        kb_procedure_name=kb_entry.title,
        is_safe_preapproved=True,
        recovery_status=recovery_status,
        execution_mode="SIMULATED_EMERGENCY_RECOVERY",
        execution_details=exec_details,
        verification_passed=verified,
        verification_details=verify_details,
        emergency_notified=not verified,
        created_at=now,
    ))

    db.add(ApprovalHistory(
        approval_request_id=approval.id,
        incident_id=incident.id,
        approval_level=approval.current_level,
        administrator="NerveNet Autonomous Recovery",
        administrator_role="AUTONOMOUS_RECOVERY_ENGINE",
        decision=history_decision,
        comments=f"{exec_details} | {verify_details}",
        timestamp=now,
    ))

    db.add(IncidentHistory(
        incident_id=incident.id,
        event_type=inc_event,
        details=f"{exec_details} | {verify_details}",
        created_at=now,
    ))

    recipient_roles = ("MANAGEMENT_TEAM",) if verified else ("MANAGEMENT_TEAM", "EMERGENCY_RESPONSE_TEAM")
    for role in recipient_roles:
        db.add(ApprovalNotification(
            approval_request_id=approval.id,
            recipient_role=role,
            notification_type=notif_type,
            message=notif_msg,
            created_at=now,
        ))

    return {
        "recovery_status": recovery_status,
        "kb_procedure_code": kb_entry.procedure_code,
        "ai_analysis": ai_analysis,
        "verification_passed": verified,
    }
