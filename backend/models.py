from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    ForeignKey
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