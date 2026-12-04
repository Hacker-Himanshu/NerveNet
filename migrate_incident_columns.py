from sqlalchemy import inspect, text
from backend.database import engine, DATABASE_PATH

if not DATABASE_PATH.exists():
    raise SystemExit(f"Database not found: {DATABASE_PATH}")

migrations = {
    "incident_category": """
        ALTER TABLE incidents ADD COLUMN
        incident_category VARCHAR(50)
        NOT NULL DEFAULT 'UNKNOWN INCIDENT'
    """,
    "risk_level": """
        ALTER TABLE incidents ADD COLUMN
        risk_level VARCHAR(50) NOT NULL DEFAULT 'UNKNOWN'
    """,
    "approval_type": """
        ALTER TABLE incidents ADD COLUMN
        approval_type VARCHAR(50)
        NOT NULL DEFAULT 'HUMAN_APPROVAL_REQUIRED'
    """,
    "recommended_action": """
        ALTER TABLE incidents ADD COLUMN recommended_action TEXT
    """,
    "automatic_execution_enabled": """
        ALTER TABLE incidents ADD COLUMN
        automatic_execution_enabled BOOLEAN NOT NULL DEFAULT 0
    """
}

existing_columns = {
    column["name"]
    for column in inspect(engine).get_columns("incidents")
}

with engine.begin() as connection:
    for column_name, sql in migrations.items():
        if column_name not in existing_columns:
            connection.execute(text(sql))
            print(f"Added: {column_name}")
        else:
            print(f"Already exists: {column_name}")

print("Database migration completed successfully.")