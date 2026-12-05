from sqlalchemy.orm import Session

from backend.models import IncidentRule
from backend.schemas import AlertmanagerAlert


LAB_INCIDENT_RULES = [
    {
        "incident_type": "DEVICE_DISCONNECTED",
        "incident_description": (
            "Problem 1 (Network-Lab): Network interface brought down or device "
            "disconnected from peer link."
        ),
        "incident_category": "Critical",
        "severity": "critical",
        "risk_level": "High",
        "approval_type": "HUMAN_APPROVAL_REQUIRED",
        "recommended_action": (
            "Inspect interface administrative/operational state, check peer "
            "connectivity, and request approval for link_down_repair."
        ),
        "runbook_id": "link_down_repair",
        "automatic_execution_enabled": False,
        "is_active": True,
    },
    {
        "incident_type": "DNS_RESOLUTION_FAILURE",
        "incident_description": (
            "Problem 2 (Network-Lab): DNS server unavailable or failing to resolve "
            "names on UDP/TCP port 53 while underlying link stays UP."
        ),
        "incident_category": "Non-Critical",
        "severity": "medium",
        "risk_level": "Low",
        "approval_type": "AI_AUTO_APPROVAL",
        "recommended_action": (
            "Verify IP reachability to DNS resolver and inspect dnsmasq logs; "
            "eligible for policy-controlled dns_failure_recovery."
        ),
        "runbook_id": "dns_failure_recovery",
        "automatic_execution_enabled": True,
        "is_active": True,
    },
    {
        "incident_type": "INCORRECT_IP_CONFIG",
        "incident_description": (
            "Problem 3 (Network-Lab): Device interface configured with an "
            "incorrect IP address or mismatched subnet mask."
        ),
        "incident_category": "Non-Critical",
        "severity": "medium",
        "risk_level": "Low",
        "approval_type": "AI_AUTO_APPROVAL",
        "recommended_action": (
            "Inspect ip addr and routing table evidence; eligible for "
            "policy-controlled incorrect_ip_recovery."
        ),
        "runbook_id": "incorrect_ip_recovery",
        "automatic_execution_enabled": True,
        "is_active": True,
    },
    {
        "incident_type": "LATENCY_PACKET_LOSS",
        "incident_description": (
            "Problem 4 (Network-Lab): Elevated latency (120-200ms) and 5% packet "
            "loss caused by netem queueing policy on router interface."
        ),
        "incident_category": "Non-Critical",
        "severity": "medium",
        "risk_level": "Low",
        "approval_type": "AI_AUTO_APPROVAL",
        "recommended_action": (
            "Inspect tc qdisc netem rules and MTR diagnostics; eligible for "
            "policy-controlled latency_packet_loss_recovery."
        ),
        "runbook_id": "latency_packet_loss_recovery",
        "automatic_execution_enabled": True,
        "is_active": True,
    },
    {
        "incident_type": "VPN_TUNNEL_FAILURE",
        "incident_description": (
            "Problem 5 (Network-Lab): WireGuard wg0 tunnel interface down causing "
            "100% packet loss and stale cryptographic handshake."
        ),
        "incident_category": "Critical",
        "severity": "critical",
        "risk_level": "Critical",
        "approval_type": "HUMAN_APPROVAL_REQUIRED",
        "recommended_action": (
            "Verify underlay peer reachability, inspect wg show handshake state, "
            "and obtain human approval for vpn_tunnel_recovery."
        ),
        "runbook_id": "vpn_tunnel_recovery",
        "automatic_execution_enabled": False,
        "is_active": True,
    },
    {
        "incident_type": "UPSTREAM_UNREACHABLE",
        "incident_description": (
            "Problem 6 (Network-Lab): Core switch link disconnection causing a "
            "multi-edge alert storm correlated to one shared upstream root cause."
        ),
        "incident_category": "Critical",
        "severity": "critical",
        "risk_level": "Critical",
        "approval_type": "HUMAN_APPROVAL_REQUIRED",
        "recommended_action": (
            "Correlate affected edge alerts to CORE-SW-01 root dependency and "
            "obtain critical approval for core_switch_alert_storm_recovery."
        ),
        "runbook_id": "core_switch_alert_storm_recovery",
        "automatic_execution_enabled": False,
        "is_active": True,
    },
]


NETWORK_LAB_SCENARIOS = [
    {
        "scenario_id": "problem-1-device-disconnected",
        "problem_number": 1,
        "title": "Problem 1: Device Disconnected from Network",
        "device": "clab-nervnet-p1-pc1",
        "alert_type": "DEVICE_DISCONNECTED",
        "severity": "critical",
        "runbook_id": "link_down_repair",
        "summary": "Device disconnected: eth1 link down on clab-nervnet-p1-pc1",
        "description": (
            "Containerlab Problem 1 fault: eth1 interface operational state is DOWN "
            "while administratively configured. Ping from 10.10.1.1/24 to peer "
            "pc2 (10.10.1.2/24) failed with 100% packet loss."
        ),
        "fingerprint": "nervenet-lab-problem1-pc1-eth1",
    },
    {
        "scenario_id": "problem-2-dns-failure",
        "problem_number": 2,
        "title": "Problem 2: DNS Name-Resolution Failure",
        "device": "nervnet-dns-server",
        "alert_type": "DNS_RESOLUTION_FAILURE",
        "severity": "medium",
        "runbook_id": "dns_failure_recovery",
        "summary": "DNS name-resolution failure on nervnet-dns-server (10.77.0.1)",
        "description": (
            "Network-Lab Problem 2 fault: Underlying veth link to 10.77.0.1 is UP "
            "(ping passes), but dnsmasq service is unavailable on port 53. "
            "dig @10.77.0.1 app.lab.test A timed out."
        ),
        "fingerprint": "nervenet-lab-problem2-dns-server",
    },
    {
        "scenario_id": "problem-3-incorrect-ip",
        "problem_number": 3,
        "title": "Problem 3: Incorrect IP Configuration",
        "device": "nervnet-ip-client",
        "alert_type": "INCORRECT_IP_CONFIG",
        "severity": "medium",
        "runbook_id": "incorrect_ip_recovery",
        "summary": "Incorrect IP configuration on nervnet-ip-client eth0 (192.0.2.10/24)",
        "description": (
            "Network-Lab Problem 3 fault: Client eth0 is configured with 192.0.2.10/24 "
            "instead of approved subnet 10.10.10.10/24. Ping to server 10.10.10.20 "
            "failed due to subnet mismatch."
        ),
        "fingerprint": "nervenet-lab-problem3-incorrect-ip",
    },
    {
        "scenario_id": "problem-4-latency-packet-loss",
        "problem_number": 4,
        "title": "Problem 4: Network Latency & Packet Loss",
        "device": "nerv-r1",
        "alert_type": "LATENCY_PACKET_LOSS",
        "severity": "medium",
        "runbook_id": "latency_packet_loss_recovery",
        "summary": "High latency (120ms) and 5% packet loss on router nerv-r1 eth1",
        "description": (
            "Network-Lab Problem 4 fault: tc qdisc netem delay 120ms loss 5% active "
            "on nerv-r1 eth1 (10.10.2.254/24). Ping from nerv-h1 to 10.10.2.2 "
            "shows elevated RTT and packet loss."
        ),
        "fingerprint": "nervenet-lab-problem4-latency-loss",
    },
    {
        "scenario_id": "problem-5-vpn-tunnel-failure",
        "problem_number": 5,
        "title": "Problem 5: VPN Tunnel Failure",
        "device": "nervvpn-b",
        "alert_type": "VPN_TUNNEL_FAILURE",
        "severity": "critical",
        "runbook_id": "vpn_tunnel_recovery",
        "summary": "WireGuard VPN tunnel wg0 down on endpoint nervvpn-b (10.10.0.2)",
        "description": (
            "Network-Lab Problem 5 fault: Endpoint B wg0 interface is DOWN while "
            "underlay peer 192.0.2.2 remains reachable. Ping over VPN 10.10.0.2 "
            "reports 100% packet loss and stale WireGuard handshake."
        ),
        "fingerprint": "nervenet-lab-problem5-vpn-wg0",
    },
    {
        "scenario_id": "problem-6-alert-storm",
        "problem_number": 6,
        "title": "Problem 6: Core Switch Alert Storm (Root-Cause Correlation)",
        "device": "CORE-SW-01",
        "alert_type": "UPSTREAM_UNREACHABLE",
        "severity": "critical",
        "runbook_id": "core_switch_alert_storm_recovery",
        "summary": "Core switch CORE-SW-01 disconnected: 6 edge nodes reporting UPSTREAM_UNREACHABLE",
        "description": (
            "Network-Lab Problem 6 fault: nervnet-storm-core (CORE-SW-01) disconnected "
            "from nervnet-storm-net-1..6. 30 alerts from nervnet-storm-edge-01..06 "
            "correlated to single upstream root-cause candidate CORE-SW-01."
        ),
        "fingerprint": "nervenet-lab-problem6-core-storm",
    },
]


def seed_lab_incident_rules(db: Session) -> list[str]:
    """Idempotently add the 6 Network-Lab IncidentRule policies without modifying existing rules."""
    added: list[str] = []
    for rule_data in LAB_INCIDENT_RULES:
        existing = (
            db.query(IncidentRule)
            .filter(IncidentRule.incident_type == rule_data["incident_type"])
            .first()
        )
        if existing is not None:
            continue
        db.add(IncidentRule(**rule_data))
        added.append(rule_data["incident_type"])

    if added:
        db.commit()
    return added


def build_lab_alert(scenario: dict) -> AlertmanagerAlert:
    """Build a standard AlertmanagerAlert schema payload for a Network-Lab scenario."""
    return AlertmanagerAlert(
        status="firing",
        labels={
            "alertname": scenario["alert_type"],
            "alert_type": scenario["alert_type"],
            "device": scenario["device"],
            "severity": scenario["severity"],
            "lab_problem": f"problem-{scenario['problem_number']}",
        },
        annotations={
            "summary": scenario["summary"],
            "description": scenario["description"],
        },
        fingerprint=scenario["fingerprint"],
    )
