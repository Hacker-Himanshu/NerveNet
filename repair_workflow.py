from pathlib import Path
from datetime import datetime, timezone
import json
import yaml

# Project file locations
RUNBOOK_PATH = Path("RUNBOOK/link_down.yaml")
HISTORY_PATH = Path("RUNBOOK/repair_history.jsonl")

HIGH_RISK_LEVELS = {"high", "critical"}
SUPPORTED_RISK_LEVELS = {"low", "medium", "high", "critical"}


def load_runbook():
    """Load the runbook and fail closed if its safety policy is unsafe or incomplete."""
    if not RUNBOOK_PATH.exists():
        raise FileNotFoundError(f"Runbook not found: {RUNBOOK_PATH}")

    with RUNBOOK_PATH.open("r", encoding="utf-8-sig") as file:
        data = yaml.safe_load(file)

    if not isinstance(data, dict):
        raise ValueError("Invalid runbook structure.")

    risk = data.get("risk", {})
    automation = data.get("automation", {})
    human_approval = data.get("human_approval", {})
    human_verification = data.get("human_verification", {})

    if risk.get("approval_required") is not True:
        raise ValueError("High-risk pre-repair approval must be enabled.")

    required_approval_levels = set(risk.get("approval_required_for", []))
    if not HIGH_RISK_LEVELS.issubset(required_approval_levels):
        raise ValueError("Both high and critical risk levels must require pre-repair approval.")

    automatic_levels = set(risk.get("automatic_execution_risk_levels", []))
    if not automatic_levels.issubset({"low"}):
        raise ValueError("Only low-risk repairs may be configured for automatic execution.")

    if risk.get("automatic_execution_allowed") is not True:
        raise ValueError("Automatic execution is disabled in the runbook.")

    if automation.get("enabled") is not True:
        raise ValueError("Automation is disabled.")

    if automation.get("repair_high_risk") is not False:
        raise ValueError("High-risk repairs must not run autonomously.")

    if human_approval.get("required") is not True:
        raise ValueError("The pre-repair human approval section must be enabled.")

    if human_approval.get("approval_does_not_override_safety_checks") is not True:
        raise ValueError("Human approval must not bypass safety checks.")

    if human_verification.get("required") is not True:
        raise ValueError("Post-repair human verification is required.")

    return data


def diagnose_fault():
    """Create a clearly labelled test scenario; this does not read live network telemetry."""
    print("\n[1] Diagnosing network fault (SIMULATION)...")

    fault = {
        "device_name": "LAB-Router-01",
        "interface_name": "GigabitEthernet0/1",
        "fault_type": "link_down",
        "risk_level": "high",
        "interface_oper_status": "down",
        "interface_admin_status": "up",
        "diagnosis": (
            "The test scenario reports that the interface is down while it is "
            "administratively enabled."
        ),
        "root_cause_status": "scenario_defined",
        "root_cause": (
            "The test scenario is predefined as a link failure. The exact "
            "physical cause (for example, cable, peer device, or hardware) is "
            "not modeled. This is not a live diagnosis."
        ),
        "impact": (
            "Traffic using this interface may be interrupted, and connected "
            "services may be affected. The actual impact has not been measured."
        ),
        "proposed_action": (
            "Run a simulated, controlled interface-recovery attempt on the "
            "affected interface. No device configuration will be changed."
        ),
        "expected_result": (
            "In this simulation, the interface recovery check should report "
            "whether the link is operational again."
        ),
        "risk_explanation": (
            "On a real network, an incorrect recovery action could prolong the "
            "outage or interrupt traffic. The physical connection and peer "
            "device must be checked before a real repair is attempted."
        ),
        "rollback_plan": (
            "Use the saved configuration to restore the previous state only "
            "when restoration is known to be safe; otherwise stop and escalate. "
            "Rollback in this demo is only simulated."
        ),
       "evidence_source": "SIMULATED TEST DATA - NOT LIVE DEVICE TELEMETRY",
    }

    print("Fault detected:", fault["fault_type"])
    print("Device:", fault["device_name"])
    print("Interface:", fault["interface_name"])
    print("Risk level:", fault["risk_level"].upper())
    return fault


def find_missing_evidence(fault, runbook):
    """Return required evidence fields that are absent or empty."""
    missing = []
    for field in runbook.get("required_evidence", []):
        value = fault.get(field)
        if value is None or value == "":
            missing.append(field)
    return missing


def explain_issue_before_approval(fault):
    """Present decision-support information before asking for approval."""
    print("\n====================================================")
    print("          NERVENET — INFORMED APPROVAL")
    print("====================================================")
    print("SEVERITY:", fault["risk_level"].upper())
    print("\n1. WHAT HAPPENED?")
    print(fault["diagnosis"])
    print("\n2. WHAT EVIDENCE DO WE HAVE?")
    print("- Device:", fault["device_name"])
    print("- Interface:", fault["interface_name"])
    print("- Operational status:", fault["interface_oper_status"])
    print("- Administrative status:", fault["interface_admin_status"])
    print("- Evidence source:", fault["evidence_source"])
    print("\n3. WHAT IS NOT YET KNOWN?")
    print(fault["root_cause"])
    print("\n4. WHY COULD THIS MATTER?")
    print(fault["impact"])
    print("\n5. WHAT DOES NERVENET PROPOSE?")
    print(fault["proposed_action"])
    print("Expected result:", fault["expected_result"])
    print("\n6. WHAT ARE THE RISKS?")
    print(fault["risk_explanation"])
    print("\n7. WHAT IS THE ROLLBACK PLAN?")
    print(fault["rollback_plan"])
    print("\nIMPORTANT: If you do not understand the issue or need more evidence, do not approve.")


def request_pre_repair_approval(fault, runbook):
    """Require an informed human decision for high/critical risk repairs."""
    risk_level = str(fault.get("risk_level", "unknown")).lower()
    risk_policy = runbook.get("risk", {})
    approval_policy = runbook.get("human_approval", {})

    if fault.get("root_cause_status") not in {"confirmed", "scenario_defined"}:
        return {
            "required": True,
            "approved": False,
            "decision": "root_cause_unverified_escalated",
            "approver_label": None,
            "reason": "Root cause is not confirmed; investigate before requesting repair approval.",
        }

    if risk_level not in SUPPORTED_RISK_LEVELS:
        return {
            "required": True,
            "approved": False,
            "decision": "unknown_risk_escalated",
            "approver_label": None,
            "reason": "Risk level is missing or unrecognized.",
        }

    if risk_level in set(risk_policy.get("automatic_execution_risk_levels", [])):
        return {
            "required": False,
            "approved": True,
            "decision": "automatic_low_risk_policy",
            "approver_label": None,
            "reason": "Low-risk execution is explicitly permitted by the runbook.",
        }

    approval_levels = set(approval_policy.get("required_risk_levels", []))
    if risk_level not in approval_levels:
        return {
            "required": True,
            "approved": False,
            "decision": "risk_not_authorized_escalated",
            "approver_label": None,
            "reason": f"No execution policy is defined for risk level '{risk_level}'.",
        }

    explain_issue_before_approval(fault)

    while True:
        answer = input(
            "\nDecision — [A]pprove / [R]eject / [M]ore information: "
        ).strip().lower()

        if answer in {"a", "approve", "yes", "y"}:
            approver = input("Enter approver name/role label for the demo audit log: ").strip()
            if not approver:
                print("An approver label is required. No repair will be executed.")
                continue

            authorized = input(
                "Are you the designated person authorized to approve this action? (yes/no): "
            ).strip().lower()
            if authorized not in {"yes", "y"}:
                return {
                    "required": True,
                    "approved": False,
                    "decision": "not_authorized",
                    "approver_label": approver,
                    "reason": "The person did not confirm that they are authorized.",
                }

            return {
                "required": True,
                "approved": True,
                "decision": "approved",
                "approver_label": approver,
                "reason": "The human approved the described simulated action.",
            }

        if answer in {"r", "reject", "no", "n"}:
            return {
                "required": True,
                "approved": False,
                "decision": "rejected",
                "approver_label": None,
                "reason": "The human rejected the proposed action.",
            }

        if answer in {"m", "more", "info", "information"}:
            return {
                "required": True,
                "approved": False,
                "decision": "more_information_required",
                "approver_label": None,
                "reason": "The human requested more information; repair is paused for investigation.",
            }

        print("Please choose A, R, or M. If unsure, choose M.")


def execute_simulated_repair(fault, runbook, approval):
    """Run only the simulation after the policy and approval gates have passed."""
    risk_level = str(fault.get("risk_level", "unknown")).lower()
    automatic_levels = set(runbook.get("risk", {}).get("automatic_execution_risk_levels", []))

    if risk_level in HIGH_RISK_LEVELS and not (
        approval.get("required") is True
        and approval.get("approved") is True
        and approval.get("decision") == "approved"
    ):
        raise PermissionError("High-risk repair blocked: valid pre-repair approval is missing.")

    if risk_level == "low" and risk_level not in automatic_levels:
        raise PermissionError("Low-risk automatic execution is not permitted by the runbook.")

    if risk_level not in HIGH_RISK_LEVELS and risk_level != "low":
        raise PermissionError("Repair blocked: this risk level has no permitted execution path.")

    print("\n[2] Starting simulated repair...")
    print("Pre-repair approval check: PASS")
    print("Runbook safety policy check: PASS")
    print("Executing simulated action:", fault["proposed_action"])

    return {
        "executed": True,
        "mode": "simulation",
        "action": "simulated_interface_recovery",
        "message": "Simulated repair completed. No real network device was changed.",
    }


def verify_repair_automatically():
    """Simulate post-repair checks; the results are placeholders, not live tests."""
    print("\n[3] Running automatic verification (SIMULATION)...")

    checks = {
        "interface_status": True,
        "connectivity": True,
        "interface_errors": True,
    }

    for check, passed in checks.items():
        print(f"{check}: {'PASS' if passed else 'FAIL'}")

    return checks


def request_human_verification():
    """Ask for a separate human review after the simulated repair checks."""
    print("\n===================================")
    print("       POST-REPAIR VERIFICATION")
    print("===================================")
    print("The simulated repair and automatic checks have completed.")

    while True:
        answer = input("Does the repair result look acceptable? (yes/no): ").strip().lower()
        if answer in {"yes", "y"}:
            return True
        if answer in {"no", "n"}:
            return False
        print("Please enter yes or no.")


def simulate_rollback():
    """Describe a rollback simulation; no real configuration is restored."""
    print("\n[4] Starting simulated rollback...")
    print("No real device configuration has been changed by this demo.")
    return {
        "rollback_status": "simulated",
        "message": "Rollback path simulated; no real device configuration was restored.",
    }


def record_history(record):
    """Append the workflow result to a JSON Lines history file."""
    HISTORY_PATH.parent.mkdir(parents=True, exist_ok=True)
    with HISTORY_PATH.open("a", encoding="utf-8") as file:
        file.write(json.dumps(record, ensure_ascii=False) + "\n")
    print("\nRepair history saved.")


def main():
    print("\n===================================")
    print("       NERVENET REPAIR ENGINE")
    print("===================================")

    try:
        runbook = load_runbook()
        print("Runbook loaded:", runbook["name"])
        print("Automation: ENABLED (policy controlled)")
        print("High/critical risk: PRE-REPAIR HUMAN APPROVAL REQUIRED")
        print("Low risk: automatic only when explicitly allowlisted")
        print("Post-repair human verification: REQUIRED")
        print("\nNOTE: This is a simulation, not a live network repair.")

        fault = diagnose_fault()
        missing_evidence = find_missing_evidence(fault, runbook)

        approval = {
            "required": False,
            "approved": False,
            "decision": "not_requested",
            "approver_label": None,
            "reason": "Approval was not requested.",
        }
        repair = {
            "executed": False,
            "mode": "not_executed",
            "action": None,
            "message": "No repair action was executed.",
        }
        verification_checks = {}
        human_status = "NOT_REACHED"
        final_status = "ESCALATED"
        result = {}

        if missing_evidence:
            result = {
                "message": "Repair blocked because required evidence is missing.",
                "missing_evidence": missing_evidence,
            }
            final_status = "NEEDS_INVESTIGATION"
            print("\nRepair blocked. Missing required evidence:", ", ".join(missing_evidence))

        else:
            approval = request_pre_repair_approval(fault, runbook)

            if not approval["approved"]:
                result = {"message": approval["reason"]}
                if approval["decision"] == "rejected":
                    final_status = "REJECTED"
                    print("\nRepair rejected. No repair was executed.")
                else:
                    final_status = "NEEDS_INVESTIGATION"
                    print("\nRepair paused/escalated. No repair was executed.")

            else:
                repair = execute_simulated_repair(fault, runbook, approval)
                verification_checks = verify_repair_automatically()

                if not all(verification_checks.values()):
                    print("\nAutomatic verification failed.")
                    result = simulate_rollback()
                    final_status = "ESCALATED"
                    human_status = "NOT_REACHED"

                else:
                    human_verified = request_human_verification()
                    if human_verified:
                        print("\nHuman post-repair verification successful.")
                        result = {"message": "Simulated repair verified by human."}
                        final_status = "VERIFIED"
                        human_status = "APPROVED"
                    else:
                        print("\nHuman post-repair verification rejected the result.")
                        result = simulate_rollback()
                        final_status = "REJECTED"
                        human_status = "REJECTED"

        # Prepare audit fields using the names defined in the YAML runbook
        verification_result = {
            "performed": bool(verification_checks),
            "checks": verification_checks,
            "passed": (
                all(verification_checks.values())
                if verification_checks else None
            ),
        }

        rollback_status = result.get("rollback_status")

        if rollback_status is None:
            rollback_status = (
                "not_performed_no_repair_executed"
                if not repair["executed"]
                else "not_required"
            )

        history = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "runbook_id": runbook["id"],

            # Fields matching the YAML audit schema
            "device_name": fault["device_name"],
            "interface_name": fault["interface_name"],
            "detected_fault": fault["fault_type"],
            "risk_level": fault["risk_level"],
            "evidence_source": fault["evidence_source"],
            "approval_decision": approval["decision"],
            "approver_label": approval.get("approver_label"),
            "action_taken": (
                repair["action"]
                if repair["executed"]
                else "not_executed"
            ),
            "execution_result": repair["message"],
            "human_verification_status": human_status,
            "verification_result": verification_result,
            "rollback_status": rollback_status,

            # Additional useful audit information
            "execution_mode": repair["mode"],
            "approval_reason": approval["reason"],
            "final_status": final_status,
            "result": result,
        }

        record_history(history)

        print("\n===================================")
        print("       WORKFLOW SUMMARY")
        print("===================================")
        print("Pre-repair decision:", approval["decision"])
        print("Execution:", repair["mode"])
        print("Post-repair human verification:", human_status)
        print("Final status:", final_status)

        if final_status == "VERIFIED":
            print("Next: Continue to the next workflow stage.")
        elif final_status == "REJECTED":
            print("Next: Do not continue; investigate the rejected action/result.")
        else:
            print("Next: Investigate/escalate before any repair is attempted.")

    except (FileNotFoundError, ValueError, yaml.YAMLError, PermissionError) as error:
        print("\nWORKFLOW ERROR:", error)


if __name__ == "__main__":
    main()
