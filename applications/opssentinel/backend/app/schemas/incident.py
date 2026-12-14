from datetime import datetime
from enum import Enum
from typing import Any
from pydantic import BaseModel, Field


class IncidentSeverity(str, Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class IncidentStatus(str, Enum):
    OPEN = "open"
    ACKNOWLEDGED = "acknowledged"
    RESOLVED = "resolved"


class IncidentBase(BaseModel):
    title: str
    description: str
    severity: IncidentSeverity
    namespace: str | None = None
    resource_type: str
    resource_name: str
    rule_type: str
    evidence: dict[str, Any] = Field(default_factory=dict)


class IncidentCreate(IncidentBase):
    fingerprint: str


class IncidentResponse(IncidentBase):
    id: str
    fingerprint: str
    status: IncidentStatus
    first_seen_at: datetime
    last_seen_at: datetime
    acknowledged_at: datetime | None = None
    resolved_at: datetime | None = None
    occurrence_count: int = 1


class IncidentListResponse(BaseModel):
    total: int
    items: list[IncidentResponse]


class IncidentScanResponse(BaseModel):
    scanned_at: datetime
    detected_count: int
    new_incidents: int
    updated_incidents: int
    items: list[IncidentResponse]
