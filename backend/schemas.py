from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class AlertmanagerAlert(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    labels: dict[str, str] = Field(default_factory=dict)
    annotations: dict[str, str] = Field(default_factory=dict)

    starts_at: datetime | None = Field(
        default=None, alias="startsAt"
    )
    ends_at: datetime | None = Field(
        default=None, alias="endsAt"
    )

    generator_url: str | None = Field(
        default=None, alias="generatorURL"
    )
    fingerprint: str | None = None


class AlertmanagerWebhook(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    receiver: str | None = None
    status: str
    alerts: list[AlertmanagerAlert] = Field(default_factory=list)

    group_key: str | None = Field(
        default=None, alias="groupKey"
    )
    group_labels: dict[str, str] = Field(
        default_factory=dict, alias="groupLabels"
    )
    common_labels: dict[str, str] = Field(
        default_factory=dict, alias="commonLabels"
    )
    common_annotations: dict[str, str] = Field(
        default_factory=dict, alias="commonAnnotations"
    )
    external_url: str | None = Field(
        default=None, alias="externalURL"
    )
    version: str | None = None
    truncated_alerts: int = Field(
        default=0, alias="truncatedAlerts"
    )
class IncidentDecisionRequest(BaseModel):
    decision: Literal["Approve", "Reject", "Pause"]
    reason: str | None = Field(default=None, max_length=1000)
class ApprovalRequest(BaseModel):
    proposed_runbook: str = Field(
        min_length=1,
        max_length=100
    )
class ExecutionOutcomeRequest(BaseModel):
    verification_passed: bool
    explanation: str = Field(
        min_length=1,
        max_length=2000
    )