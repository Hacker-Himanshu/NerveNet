from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint
)
from sqlalchemy.orm import relationship

from backend.database import Base


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)

    incident_code = Column(String(50), unique=True, index=True)
    fingerprint = Column(String(100), index=True)

    summary = Column(Text, nullable=False)
    affected_device = Column(String(255))
    alert_type = Column(String(100))
    severity = Column(String(50))
    evidence = Column(Text)
    incident_category = Column(
        String(50),
        default="UNKNOWN INCIDENT",
        nullable=False
    )
    risk_level = Column(
        String(50),
        default="UNKNOWN",
        nullable=False
    )
    approval_type = Column(
        String(50),
        default="HUMAN_APPROVAL_REQUIRED",
        nullable=False
    )
    recommended_action = Column(Text, nullable=True)
    automatic_execution_enabled = Column(
        Boolean,
        default=False,
        nullable=False
    )

    status = Column(String(50), default="New", index=True)

    repeat_count = Column(Integer, default=1)

    first_seen = Column(DateTime, default=datetime.utcnow)
    last_seen = Column(DateTime, default=datetime.utcnow)

    proposed_runbook = Column(String(100), nullable=True)
    decision = Column(String(50), nullable=True)
    decision_reason = Column(Text, nullable=True)
    result = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )

    history = relationship(
        "IncidentHistory",
        back_populates="incident",
        cascade="all, delete-orphan"
    )
    approval_requests = relationship(
        "ApprovalRequest",
        back_populates="incident"
    )


class IncidentHistory(Base):
    __tablename__ = "incident_history"

    id = Column(Integer, primary_key=True, index=True)

    incident_id = Column(
        Integer,
        ForeignKey("incidents.id"),
        nullable=False
    )

    event_type = Column(String(100), nullable=False)
    details = Column(Text)

    created_at = Column(DateTime, default=datetime.utcnow)

    incident = relationship(
        "Incident",
        back_populates="history"
    )


# =====================================================
# NEW MODEL 1: CENTRALIZED INCIDENT RULES
# =====================================================

class IncidentRule(Base):
    __tablename__ = "incident_rules"

    id = Column(Integer, primary_key=True, index=True)
    incident_type = Column(String(100), nullable=False, index=True)
    incident_description = Column(Text, nullable=False)
    incident_category = Column(String(50), nullable=False)
    severity = Column(String(50), nullable=False)
    risk_level = Column(String(50), nullable=False)
    approval_type = Column(String(50), nullable=False)
    recommended_action = Column(Text)
    runbook_id = Column(String(100), nullable=True)
    automatic_execution_enabled = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )


# =====================================================
# NEW MODEL 2: APPROVAL LEVELS
# =====================================================

class ApprovalLevel(Base):
    __tablename__ = "approval_levels"

    __table_args__ = (
        UniqueConstraint("level_number", name="uq_approval_level_number"),
        CheckConstraint(
            "level_number >= 1 AND level_number <= 4",
            name="check_approval_level_number"
        ),
        CheckConstraint(
            "approval_timeout_minutes > 0",
            name="check_approval_timeout"
        )
    )

    id = Column(Integer, primary_key=True, index=True)
    level_number = Column(Integer, nullable=False)
    level_name = Column(String(100), nullable=False)
    assigned_role = Column(String(100), nullable=False)
    approval_timeout_minutes = Column(Integer, default=5, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )


# =====================================================
# NEW MODEL 3: APPROVAL REQUESTS
# =====================================================

class ApprovalRequest(Base):
    __tablename__ = "approval_requests"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(
        Integer,
        ForeignKey("incidents.id"),
        nullable=False,
        index=True
    )
    current_level = Column(Integer, nullable=False, default=1)
    assigned_user = Column(String(255), nullable=True)
    assigned_role = Column(String(100), nullable=True)
    approval_status = Column(
        String(50),
        default="WAITING",
        nullable=False,
        index=True
    )
    created_at = Column(DateTime, default=datetime.utcnow)
    deadline = Column(DateTime, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )

    incident = relationship(
        "Incident",
        back_populates="approval_requests"
    )
    history = relationship(
        "ApprovalHistory",
        back_populates="approval_request"
    )
    notifications = relationship(
        "ApprovalNotification",
        back_populates="approval_request"
    )


# =====================================================
# NEW MODEL 4: APPROVAL HISTORY
# =====================================================

class ApprovalHistory(Base):
    __tablename__ = "approval_history"

    id = Column(Integer, primary_key=True, index=True)
    approval_request_id = Column(
        Integer,
        ForeignKey("approval_requests.id"),
        nullable=False,
        index=True
    )
    incident_id = Column(
        Integer,
        ForeignKey("incidents.id"),
        nullable=False,
        index=True
    )
    approval_level = Column(Integer, nullable=False)
    administrator = Column(String(255), nullable=True)
    administrator_role = Column(String(100), nullable=True)
    decision = Column(String(50), nullable=False)
    comments = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)

    approval_request = relationship(
        "ApprovalRequest",
        back_populates="history"
    )
    incident = relationship("Incident")


# =====================================================
# NEW MODEL 5: APPROVAL NOTIFICATIONS
# =====================================================

class ApprovalNotification(Base):
    __tablename__ = "approval_notifications"

    id = Column(Integer, primary_key=True, index=True)
    approval_request_id = Column(
        Integer,
        ForeignKey("approval_requests.id"),
        nullable=False,
        index=True
    )
    recipient_role = Column(String(100), nullable=False)
    recipient_user = Column(String(255), nullable=True)
    notification_type = Column(String(100), nullable=False)
    message = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    approval_request = relationship(
        "ApprovalRequest",
        back_populates="notifications"
    )


# =====================================================
# NEW MODEL 6: APPROVAL CONFIGURATION AUDIT
# =====================================================

class ApprovalConfigAudit(Base):
    __tablename__ = "approval_config_audit"

    id = Column(Integer, primary_key=True, index=True)
    changed_by = Column(String(255), nullable=True)
    action_type = Column(String(100), nullable=False)
    entity_type = Column(String(100), nullable=False)
    entity_id = Column(Integer, nullable=True)
    old_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


# =====================================================
# NEW MODEL: ADMINISTRATOR ACCOUNTS
# =====================================================

class UserAccount(Base):
    __tablename__ = "user_accounts"

    id = Column(Integer, primary_key=True, index=True)

    username = Column(
        String(100),
        unique=True,
        nullable=False,
        index=True
    )

    password_hash = Column(
        String(255),
        nullable=False
    )

    role = Column(
        String(100),
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )

    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )


# =====================================================
# AUTOMATION PAUSE / RESUME CONTROL
# =====================================================

class AutomationControl(Base):
    __tablename__ = "automation_control"

    id = Column(Integer, primary_key=True)

    is_paused = Column(
        Boolean,
        default=False,
        nullable=False
    )

    pause_reason = Column(Text, nullable=True)

    updated_by = Column(String(255), nullable=True)

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )

    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )


# =====================================================
# RUNBOOK EXECUTION AUDIT LOG
# =====================================================

class RunbookExecution(Base):
    __tablename__ = "runbook_executions"

    id = Column(Integer, primary_key=True, index=True)
    runbook_id = Column(String(100), nullable=False, index=True)
    runbook_name = Column(String(255), nullable=False)
    incident_id = Column(
        Integer,
        ForeignKey("incidents.id"),
        nullable=True,
        index=True
    )
    incident_code = Column(String(50), nullable=True, index=True)
    affected_device = Column(String(255), nullable=True)
    executed_by = Column(String(255), nullable=False)
    executed_role = Column(String(100), nullable=False)
    execution_mode = Column(
        String(50),
        default="SIMULATED_EXECUTION",
        nullable=False
    )
    execution_status = Column(
        String(50),
        nullable=False
    )
    safety_checks_passed = Column(
        Boolean,
        default=False,
        nullable=False
    )
    verification_status = Column(
        String(50),
        default="PENDING_VERIFICATION",
        nullable=False
    )
    summary = Column(Text, nullable=False)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    incident = relationship("Incident")


# =====================================================
# AUTONOMOUS EMERGENCY RECOVERY KNOWLEDGE BASE & LOGS
# =====================================================

class RecoveryKnowledgeBase(Base):
    __tablename__ = "recovery_knowledge_base"

    id = Column(Integer, primary_key=True, index=True)
    procedure_code = Column(String(100), unique=True, nullable=False, index=True)
    title = Column(String(255), nullable=False)
    incident_types = Column(Text, nullable=False)  # Comma-separated alert_types
    runbook_id = Column(String(100), nullable=True)
    description = Column(Text, nullable=False)
    recovery_steps = Column(Text, nullable=False)
    verification_checks = Column(Text, nullable=False)
    risk_classification = Column(String(50), nullable=False)  # SAFE, RESTRICTED, DANGEROUS
    is_safe = Column(Boolean, default=False, nullable=False)
    is_tested = Column(Boolean, default=False, nullable=False)
    is_pre_approved = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )


class EmergencyRecoveryLog(Base):
    __tablename__ = "emergency_recovery_logs"

    id = Column(Integer, primary_key=True, index=True)
    approval_request_id = Column(
        Integer,
        ForeignKey("approval_requests.id"),
        nullable=False,
        index=True
    )
    incident_id = Column(
        Integer,
        ForeignKey("incidents.id"),
        nullable=False,
        index=True
    )
    incident_code = Column(String(50), nullable=False, index=True)
    trigger_reason = Column(
        String(100),
        default="ALL_4_LEVELS_TIMED_OUT",
        nullable=False
    )
    ai_analysis = Column(Text, nullable=False)
    kb_procedure_code = Column(String(100), nullable=True)
    kb_procedure_name = Column(String(255), nullable=True)
    is_safe_preapproved = Column(Boolean, default=False, nullable=False)
    recovery_status = Column(
        String(50),
        nullable=False,
        index=True
    )  # RESOLVED, RECOVERY_FAILED, BLOCKED_NEEDS_ATTENTION
    execution_mode = Column(
        String(50),
        default="SIMULATED_EMERGENCY_RECOVERY",
        nullable=False
    )
    execution_details = Column(Text, nullable=True)
    verification_passed = Column(Boolean, nullable=True)
    verification_details = Column(Text, nullable=True)
    emergency_notified = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    approval_request = relationship("ApprovalRequest")
    incident = relationship("Incident")
