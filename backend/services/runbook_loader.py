from pathlib import Path
from typing import Any


RUNBOOK_DIR = Path(__file__).resolve().parent.parent.parent / "RUNBOOK"

HIGH_RISK_LEVELS = {"high", "critical"}
REQUIRED_YAML_FIELDS = [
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


def _parse_scalar(raw: str) -> Any:
    value = raw.strip()
    if value == "":
        return ""
    if (value.startswith('"') and value.endswith('"')) or (
        value.startswith("'") and value.endswith("'")
    ):
        return value[1:-1]
    lowered = value.lower()
    if lowered == "true":
        return True
    if lowered == "false":
        return False
    if lowered in {"null", "~"}:
        return None
    if value.lstrip("-").isdigit():
        try:
            return int(value)
        except ValueError:
            pass
    return value


def _strip_comment(line: str) -> str:
    in_single = False
    in_double = False
    for index, ch in enumerate(line):
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == "#" and not in_single and not in_double:
            if index == 0 or line[index - 1].isspace():
                return line[:index]
    return line


def _parse_simple_yaml(text: str) -> dict[str, Any]:
    """Parse NerveNet runbook YAML files without requiring external PyYAML."""
    try:
        import yaml  # type: ignore

        loaded = yaml.safe_load(text)
        return loaded if isinstance(loaded, dict) else {}
    except ImportError:
        pass

    lines = text.splitlines()
    tokens: list[tuple[int, str]] = []
    index = 0
    while index < len(lines):
        raw_line = _strip_comment(lines[index]).rstrip()
        if not raw_line.strip():
            index += 1
            continue
        indent = len(raw_line) - len(raw_line.lstrip(" "))
        stripped = raw_line.strip()
        tokens.append((indent, stripped))
        index += 1

    def parse_block(pos: int, expected_indent: int) -> tuple[Any, int]:
        if pos >= len(tokens):
            return {}, pos
        _, first_text = tokens[pos]
        if first_text.startswith("- "):
            return parse_list(pos, expected_indent)
        return parse_dict(pos, expected_indent)

    def parse_list(pos: int, base_indent: int) -> tuple[list[Any], int]:
        items: list[Any] = []
        while pos < len(tokens):
            indent, text = tokens[pos]
            if indent < base_indent or not text.startswith("- "):
                break
            if indent > base_indent:
                break
            remainder = text[2:].strip()
            pos += 1
            if ":" in remainder and not remainder.startswith(('"', "'")):
                key_part, _, val_part = remainder.partition(":")
                item_dict: dict[str, Any] = {
                    key_part.strip(): _parse_scalar(val_part)
                    if val_part.strip()
                    else None
                }
                while pos < len(tokens) and tokens[pos][0] > base_indent:
                    sub_indent, sub_text = tokens[pos]
                    if ":" in sub_text and not sub_text.startswith("- "):
                        k, _, v = sub_text.partition(":")
                        k = k.strip()
                        v = v.strip()
                        pos += 1
                        if v in {">", "|"}:
                            block_lines: list[str] = []
                            if pos < len(tokens):
                                block_indent = tokens[pos][0]
                                while pos < len(tokens) and tokens[pos][0] >= block_indent:
                                    block_lines.append(tokens[pos][1])
                                    pos += 1
                            item_dict[k] = " ".join(block_lines) if v == ">" else "\n".join(block_lines)
                        elif v == "" and pos < len(tokens) and tokens[pos][0] > sub_indent:
                            nested, pos = parse_block(pos, tokens[pos][0])
                            item_dict[k] = nested
                        else:
                            item_dict[k] = _parse_scalar(v)
                    else:
                        break
                items.append(item_dict)
            else:
                items.append(_parse_scalar(remainder))
        return items, pos

    def parse_dict(pos: int, base_indent: int) -> tuple[dict[str, Any], int]:
        result: dict[str, Any] = {}
        while pos < len(tokens):
            indent, text = tokens[pos]
            if indent < base_indent or text.startswith("- "):
                break
            if indent > base_indent:
                break
            if ":" not in text:
                pos += 1
                continue
            key, _, val = text.partition(":")
            key = key.strip()
            val = val.strip()
            pos += 1
            if val in {">", "|"}:
                block_lines: list[str] = []
                if pos < len(tokens) and tokens[pos][0] > indent:
                    block_indent = tokens[pos][0]
                    while pos < len(tokens) and tokens[pos][0] >= block_indent:
                        block_lines.append(tokens[pos][1])
                        pos += 1
                result[key] = " ".join(block_lines) if val == ">" else "\n".join(block_lines)
            elif val == "":
                if pos < len(tokens) and tokens[pos][0] >= indent:
                    next_indent, next_text = tokens[pos]
                    if next_indent > indent or (next_indent == indent and next_text.startswith("- ")):
                        nested, pos = parse_block(pos, next_indent)
                        result[key] = nested
                    else:
                        result[key] = None
                else:
                    result[key] = None
            else:
                result[key] = _parse_scalar(val)
        return result, pos

    parsed, _ = parse_block(0, tokens[0][0] if tokens else 0)
    return parsed if isinstance(parsed, dict) else {}


def validate_runbook_policy(data: dict[str, Any]) -> tuple[bool, str]:
    """Validate runbook policy safety requirements (fail-closed)."""
    if not isinstance(data, dict) or not data:
        return False, "Runbook must contain a valid YAML object."

    missing_fields = [field for field in REQUIRED_YAML_FIELDS if field not in data]
    if missing_fields:
        return False, "Missing required fields: " + ", ".join(missing_fields)

    risk = data.get("risk") or {}
    automation = data.get("automation") or {}
    approval = data.get("human_approval") or {}
    human_verification = data.get("human_verification") or {}

    if risk.get("approval_required") is not True:
        return False, "Pre-repair human approval must be enabled."

    approval_levels = risk.get("approval_required_for")
    if not isinstance(approval_levels, list) or not HIGH_RISK_LEVELS.issubset(set(approval_levels)):
        return False, "High and critical risk repairs must require human approval."

    automatic_levels = risk.get("automatic_execution_risk_levels")
    if not isinstance(automatic_levels, list) or not set(automatic_levels).issubset({"low"}):
        return False, "Only low-risk repairs may be allowlisted for automatic execution."

    if automation.get("repair_high_risk") is not False:
        return False, "High-risk autonomous repairs must be disabled."

    if approval.get("required") is not True or approval.get("approval_does_not_override_safety_checks") is not True:
        return False, "Pre-repair approval and safety check enforcement must be enabled."

    if human_verification.get("required") is not True:
        return False, "Post-repair human verification must be required."

    return True, "Runbook safety policy validated."


def load_yaml_runbooks() -> list[dict[str, Any]]:
    """Load all YAML runbooks from the RUNBOOK directory."""
    if not RUNBOOK_DIR.exists():
        return []

    loaded: list[dict[str, Any]] = []
    for file_path in sorted(RUNBOOK_DIR.glob("*.yaml")):
        text = file_path.read_text(encoding="utf-8-sig")
        data = _parse_simple_yaml(text)
        if not data:
            continue

        valid, validation_msg = validate_runbook_policy(data)
        supported_fault = data.get("supported_fault") or {}
        risk = data.get("risk") or {}
        automation = data.get("automation") or {}
        human_approval = data.get("human_approval") or {}
        human_verification = data.get("human_verification") or {}
        rollback = data.get("rollback") or {}

        raw_steps = data.get("repair_steps") or []
        steps = [
            step.get("action", str(step)) if isinstance(step, dict) else str(step)
            for step in raw_steps
        ]

        escalations = [
            f"{item.get('condition', '')}: {item.get('action', '')}".strip(": ")
            for item in (data.get("escalation") or [])
            if isinstance(item, dict)
        ]

        fault_type = supported_fault.get("type")
        associated_types = [str(fault_type)] if fault_type else []
        risk_level_str = str(risk.get("level") or "variable").lower()
        auto_levels = {
            str(lvl).lower()
            for lvl in (risk.get("automatic_execution_risk_levels") or [])
        }
        auto_allowed = bool(
            risk.get("automatic_execution_allowed", False)
            and automation.get("enabled", False)
        )
        is_low_risk_auto = auto_allowed and risk_level_str in auto_levels

        loaded.append({
            "id": str(data.get("id") or file_path.stem),
            "name": str(data.get("name") or file_path.stem),
            "version": str(data.get("version") or "1.0"),
            "status": str(data.get("status") or "active"),
            "source": "yaml_runbook",
            "file_name": file_path.name,
            "description": str(data.get("description") or "").strip(),
            "associated_incident_types": associated_types,
            "incident_category": "Non-Critical" if is_low_risk_auto else "Critical / Variable",
            "risk_level": str(risk.get("level") or "variable"),
            "safety_classification": "Safe" if is_low_risk_auto else "Restricted",
            "approval_required": not is_low_risk_auto,
            "approval_required_for": list(risk.get("approval_required_for") or ["high", "critical"]),
            "automatic_execution_allowed": auto_allowed,
            "automatic_execution_risk_levels": list(risk.get("automatic_execution_risk_levels") or []),
            "human_verification_required": bool(human_verification.get("required", True)),
            "required_evidence": list(data.get("required_evidence") or []),
            "prechecks": list(data.get("prechecks") or []),
            "steps": steps,
            "verification_checks": list(data.get("verification") or []),
            "rollback_instructions": str(rollback.get("instructions") or "").strip(),
            "escalation_rules": escalations,
            "policy_validated": valid,
            "policy_validation_message": validation_msg,
            "executor_mode": "SIMULATED_EXECUTION",
            "executor_note": (
                "No live network device executor is connected. Execution runs a "
                "policy-checked simulation and requires independent post-repair verification."
            ),
        })

    return loaded
