
from sqlalchemy.orm import Session

from backend.models import ApprovalLevel


DEFAULT_APPROVAL_LEVELS = [
    {
        "level_number": 1,
        "level_name": "Network Operator",
        "assigned_role": "NETWORK_OPERATOR",
        "approval_timeout_minutes": 5
    },
    {
        "level_number": 2,
        "level_name": "Senior Network Engineer",
        "assigned_role": "SENIOR_NETWORK_ENGINEER",
        "approval_timeout_minutes": 5
    },
    {
        "level_number": 3,
        "level_name": "Network Administrator",
        "assigned_role": "NETWORK_ADMINISTRATOR",
        "approval_timeout_minutes": 10
    },
    {
        "level_number": 4,
        "level_name": "System Manager",
        "assigned_role": "SUPER_ADMIN",
        "approval_timeout_minutes": 15
    }
]


def seed_approval_levels(db: Session):
    inserted_levels = []

    try:
        for level_data in DEFAULT_APPROVAL_LEVELS:

            existing = (
                db.query(ApprovalLevel)
                .filter(
                    ApprovalLevel.level_number
                    == level_data["level_number"]
                )
                .first()
            )

            # Do not overwrite existing administrator settings.
            if existing is not None:
                continue

            new_level = ApprovalLevel(**level_data)

            db.add(new_level)
            inserted_levels.append(level_data["level_name"])

        db.commit()

        return inserted_levels

    except Exception:
        db.rollback()
        raise
