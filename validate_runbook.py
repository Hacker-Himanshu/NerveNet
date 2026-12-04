
from pathlib import Path
import yaml


# Required fields in every repair procedure
REQUIRED_FIELDS = [
    "id",
    "name",
    "version",
    "module",
    "status",
    "description",
    "supported_fault",
    "required_evidence",
    "prechecks",
    "risk",
    "automation",
    "human_approval",
    "repair_steps",
    "human_verification",
    "verification",
    "rollback",
    "escalation",
    "history",
]


def fail(message):
    """Display an error and stop validation."""
    print(f"ERROR: {message}")
    return False


def validate_runbook(file_path):
    path = Path(file_path)

    print("\n===================================")
    print("       NERVENET RUNBOOK CHECK")
    print("===================================\n")

    # 1. Check file existence
    if not path.exists():
        return fail(f"File not found: {path}")

    # 2. Load YAML safely
    try:
        with path.open("r", encoding="utf-8-sig") as file:
            data = yaml.safe_load(file)

    except yaml.YAMLError as error:
        return fail(f"Invalid YAML syntax:\n{error}")

    # 3. Check YAML structure
    if not isinstance(data, dict):
        return fail("Runbook must contain a YAML object.")

    # 4. Check required fields
    missing_fields = [
        field for field in REQUIRED_FIELDS
        if field not in data
    ]

    if missing_fields:
        return fail(
            "Missing required fields: " + ", ".join(missing_fields)
        )

    # 5. Check required sections are objects
    object_fields = [
        "supported_fault",
        "risk",
        "automation",
        "human_approval",
        "human_verification",
        "rollback",
        "history",
    ]

    for field in object_fields:
        if not isinstance(data[field], dict):
            return fail(f"'{field}' must be a YAML object.")

    # 6. Check required lists
    list_fields = [
        "required_evidence",
        "prechecks",
        "repair_steps",
        "verification",
        "escalation",
    ]

    for field in list_fields:
        if not isinstance(data[field], list) or not data[field]:
            return fail(f"'{field}' must be a non-empty list.")

    risk = data["risk"]
    automation = data["automation"]
    approval = data["human_approval"]
    human = data["human_verification"]
    rollback = data["rollback"]
    history = data["history"]

    # -----------------------------------
    # 7. RISK AND AUTOMATIC EXECUTION POLICY
    # -----------------------------------

    if risk.get("approval_required") is not True:
        return fail("Pre-repair human approval must be enabled.")

    approval_levels = risk.get("approval_required_for")

    if not isinstance(approval_levels, list):
        return fail("'approval_required_for' must be a list.")

    if not {"high", "critical"}.issubset(set(approval_levels)):
        return fail(
            "HIGH and CRITICAL risk repairs must require approval."
        )

    automatic_levels = risk.get("automatic_execution_risk_levels")

    if not isinstance(automatic_levels, list):
        return fail(
            "'automatic_execution_risk_levels' must be a list."
        )

    if set(automatic_levels) != {"low"}:
        return fail(
            "Only LOW-risk repairs may be allowlisted for automatic execution."
        )

    if risk.get("automatic_execution_allowed") is not True:
        return fail("Automatic execution policy must be enabled.")

    if risk.get("human_verification_required") is not True:
        return fail("Post-repair human verification must be required.")

    # -----------------------------------
    # 8. AUTOMATION SETTINGS
    # -----------------------------------

    if automation.get("enabled") is not True:
        return fail("Automation must be enabled.")

    if automation.get("mode") != "policy_controlled":
        return fail("Automation mode must be policy_controlled.")

    if automation.get("repair_high_risk") is not False:
        return fail("High-risk autonomous repairs must be disabled.")

    if automation.get("verify_after_repair") is not True:
        return fail("Post-repair automatic verification must be enabled.")

    if automation.get("rollback_on_failure") is not True:
        return fail("Rollback on failure must be enabled.")

    # -----------------------------------
    # 9. PRE-REPAIR HUMAN APPROVAL
    # -----------------------------------

    if approval.get("required") is not True:
        return fail("Pre-repair human approval must be enabled.")

    if approval.get("stage") != "pre_repair":
        return fail("Human approval must happen before repair execution.")

    if approval.get(
        "approval_does_not_override_safety_checks"
    ) is not True:
        return fail("Human approval must not bypass safety checks.")

    required_approval_levels = approval.get("required_risk_levels")

    if not isinstance(required_approval_levels, list):
        return fail("'required_risk_levels' must be a list.")

    if not {"high", "critical"}.issubset(
        set(required_approval_levels)
    ):
        return fail(
            "Human approval must cover HIGH and CRITICAL risk."
        )

    if set(approval_levels) != set(required_approval_levels):
        return fail(
            "Risk approval levels must agree between risk and human_approval."
        )

    decisions = approval.get("available_decisions")

    if not isinstance(decisions, list):
        return fail("'available_decisions' must be a list.")

    required_decisions = {
        "approve",
        "reject",
        "more_information",
    }

    if not required_decisions.issubset(set(decisions)):
        return fail(
            "Approval must support approve, reject and more_information."
        )

    # Check what happens after each human decision
    expected_actions = {
        "on_approved": "execute_only_after_safety_checks",
        "on_rejected": "stop_and_escalate",
        "on_more_information": "stop_and_investigate",
    }

    for field, expected in expected_actions.items():
        if approval.get(field) != expected:
            return fail(
                f"Incorrect approval policy: {field} must be '{expected}'."
            )

    # Check explanation provided before approval
    explanation_fields = approval.get("explanation_fields")

    if not isinstance(explanation_fields, list):
        return fail("'explanation_fields' must be a list.")

    required_explanations = {
        "what_happened",
        "evidence",
        "what_is_unknown",
        "potential_impact",
        "proposed_action",
        "expected_result",
        "risks",
        "rollback_plan",
    }

    if not required_explanations.issubset(set(explanation_fields)):
        return fail(
            "Approval explanation is missing required information."
        )

    # -----------------------------------
    # 10. POST-REPAIR HUMAN VERIFICATION
    # -----------------------------------

    if human.get("required") is not True:
        return fail("Post-repair human verification must be enabled.")

    if human.get("stage") != "post_repair":
        return fail("Human verification must happen after repair.")

    if human.get("on_verified") != "continue_workflow":
        return fail("Verified repairs must continue the workflow.")

    if human.get("on_rejected") != "rollback_and_investigate":
        return fail(
            "Rejected verification must trigger rollback and investigation."
        )

    # -----------------------------------
    # 11. ROLLBACK POLICY
    # -----------------------------------

    if rollback.get("required") is not True:
        return fail("Rollback policy must be enabled.")

    if rollback.get("on_verification_failure") is not True:
        return fail("Rollback on verification failure must be enabled.")

    if rollback.get("on_pre_repair_rejection") != "no_change_and_escalate":
        return fail(
            "Pre-repair rejection must result in no change and escalation."
        )

    # -----------------------------------
    # 12. ESCALATION POLICY
    # -----------------------------------

    required_escalations = {
        "Required evidence is missing or invalid",
        "Root cause is unknown or cannot be verified",
        "Human rejects the proposed action",
        "Human requests more information",
        "Physical damage is suspected",
        "Automatic repair or verification fails",
        "Rollback is unsafe or unsuccessful",
    }

    escalation_conditions = {
        item.get("condition")
        for item in data["escalation"]
        if isinstance(item, dict)
        and isinstance(item.get("condition"), str)
    }

    missing_escalations = required_escalations - escalation_conditions

    if missing_escalations:
        return fail(
            "Missing escalation conditions: "
            + ", ".join(sorted(missing_escalations))
        )

    # -----------------------------------
    # 13. AUDIT HISTORY
    # -----------------------------------

    if history.get("record_required") is not True:
        return fail("Repair history recording must be enabled.")

    history_fields = history.get("fields")

    if not isinstance(history_fields, list):
        return fail("'history.fields' must be a list.")

    required_history_fields = {
        "timestamp",
        "device_name",
        "interface_name",
        "detected_fault",
        "risk_level",
        "evidence_source",
        "approval_decision",
        "approver_label",
        "action_taken",
        "execution_result",
        "human_verification_status",
        "verification_result",
        "rollback_status",
    }

    if not required_history_fields.issubset(set(history_fields)):
        return fail("Repair history is missing required audit fields.")

    # -----------------------------------
    # 14. REPAIR STEP STRUCTURE AND ORDER
    # -----------------------------------

    for index, step in enumerate(data["repair_steps"], start=1):

        if not isinstance(step, dict):
            return fail(f"Repair step {index} must be an object.")

        if step.get("step") != index or not isinstance(
            step.get("action"), str
        ):
            return fail(
                f"Repair step {index} is incomplete or out of order."
            )

    actions = [
        step["action"].lower()
        for step in data["repair_steps"]
    ]

    explanation_positions = [
        i for i, action in enumerate(actions)
        if "explain" in action
    ]

    approval_positions = [
        i for i, action in enumerate(actions)
        if "approval" in action
    ]

    execution_positions = [
        i for i, action in enumerate(actions)
        if "execute" in action
    ]

    if not explanation_positions or not approval_positions or not execution_positions:
        return fail(
            "Repair steps must include explanation, approval and execution."
        )

    if not (
        explanation_positions[0]
        < approval_positions[0]
        < execution_positions[0]
    ):
        return fail(
            "Issue explanation and human approval must come before repair execution."
        )

    # -----------------------------------
    # VALIDATION SUCCESS
    # -----------------------------------

    print("SUCCESS: Runbook validation passed!")
    print("-----------------------------------")
    print(f"Runbook           : {data['name']}")
    print(f"ID                : {data['id']}")
    print(f"Version           : {data['version']}")
    print(f"Module            : {data['module']}")
    print(f"Repair Steps      : {len(data['repair_steps'])}")
    print(f"Risk Level        : {risk.get('level')}")
    print("Automation        : ENABLED")
    print("Execution Policy  : POLICY CONTROLLED")
    print("Low-Risk Auto     : ALLOWLISTED")
    print("High-Risk Repair  : HUMAN APPROVAL REQUIRED")
    print("Pre-Repair Review : ENABLED")
    print("Post-Repair Review: REQUIRED")
    print("Rollback Policy   : ENABLED")
    print("Audit History     : REQUIRED")
    print("-----------------------------------")
    print("STATUS: RUNBOOK POLICY VALIDATED")
    print("\nNOTE: Validation checks runbook configuration only.")
    print("It does not execute or test network repairs.")

    return True


if __name__ == "__main__":
    runbook_file = Path("RUNBOOK") / "link_down.yaml"
    validate_runbook(runbook_file)
