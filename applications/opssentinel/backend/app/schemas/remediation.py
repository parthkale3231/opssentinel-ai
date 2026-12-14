from datetime import datetime
from enum import Enum
from typing import Any
from pydantic import BaseModel, Field


class RemediationRiskLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class RemediationActionType(str, Enum):
    RESTART_WORKLOAD = "restart_workload"
    SCALE_REPLICAS = "scale_replicas"
    ROLLBACK_DEPLOYMENT = "rollback_deployment"
    PATCH_IMAGE = "patch_image"


class RemediationExecutionMode(str, Enum):
    AUTONOMOUS = "autonomous"
    MANUAL_APPROVAL = "manual_approval"


class RemediationStatus(str, Enum):
    PENDING_APPROVAL = "pending_approval"
    APPROVED = "approved"
    EXECUTING = "executing"
    VERIFYING = "verifying"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    REJECTED = "rejected"
    ABORTED = "aborted"


class VerificationStatus(str, Enum):
    PENDING = "pending"
    PASSED = "passed"
    FAILED = "failed"


class RemediationPlanBase(BaseModel):
    incident_id: str
    action_type: RemediationActionType
    risk_level: RemediationRiskLevel
    execution_mode: RemediationExecutionMode
    target_namespace: str
    target_resource_type: str
    target_resource_name: str
    action_payload: dict[str, Any] = Field(default_factory=dict)
    safety_checks: list[str] = Field(default_factory=list)
    requires_approval: bool = False


class RemediationPlanCreate(RemediationPlanBase):
    pass


class RemediationPlanResponse(RemediationPlanBase):
    id: str
    status: RemediationStatus
    approved_by: str | None = None
    approved_at: datetime | None = None
    rejected_by: str | None = None
    rejected_at: datetime | None = None
    executed_at: datetime | None = None
    completed_at: datetime | None = None
    execution_output: str | None = None
    verification_status: VerificationStatus = VerificationStatus.PENDING
    created_at: datetime


class RemediationPlanListResponse(BaseModel):
    total: int
    items: list[RemediationPlanResponse]


class RemediationApprovalRequest(BaseModel):
    operator_name: str = "operator"
    comment: str | None = None


class RemediationRejectRequest(BaseModel):
    operator_name: str = "operator"
    reason: str


class RemediationAuditLogResponse(BaseModel):
    id: str
    plan_id: str
    incident_id: str
    event_type: str
    actor: str
    details: str
    timestamp: datetime


class RemediationAuditLogListResponse(BaseModel):
    total: int
    items: list[RemediationAuditLogResponse]


class RemediationKillSwitchResponse(BaseModel):
    kill_switch_active: bool
    autonomous_enabled: bool
    max_autonomous_actions_per_hour: int
    message: str | None = None

