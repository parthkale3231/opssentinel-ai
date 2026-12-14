from fastapi import APIRouter, HTTPException, Query, status
from app.core.config import settings
from app.db import remediation_repository
from app.schemas.remediation import (
    RemediationApprovalRequest,
    RemediationAuditLogListResponse,
    RemediationAuditLogResponse,
    RemediationKillSwitchResponse,
    RemediationPlanListResponse,
    RemediationPlanResponse,
    RemediationRejectRequest,
)
from app.services import remediation_service
from app.services.remediation_policy import is_kill_switch_active, set_kill_switch

router = APIRouter(prefix="/api/v1/remediations", tags=["remediations"])


@router.post(
    "/plan/{incident_id}",
    response_model=RemediationPlanResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate remediation plan for an incident",
)
def plan_remediation(incident_id: str):
    try:
        plan = remediation_service.create_remediation_plan_for_incident(incident_id)
        return RemediationPlanResponse(**plan)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Remediation plan generation failed: {str(e)}",
        )


@router.get(
    "/plans",
    response_model=RemediationPlanListResponse,
    summary="List remediation plans",
)
def list_plans(
    status_filter: str | None = Query(None, alias="status"),
    incident_id: str | None = None,
    namespace: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    items, total = remediation_repository.list_plans(
        status=status_filter,
        incident_id=incident_id,
        target_namespace=namespace,
        limit=limit,
        offset=offset,
    )
    return RemediationPlanListResponse(
        total=total,
        items=[RemediationPlanResponse(**item) for item in items],
    )


@router.get(
    "/plans/{plan_id}",
    response_model=RemediationPlanResponse,
    summary="Get remediation plan details",
)
def get_plan(plan_id: str):
    plan = remediation_repository.get_plan_by_id(plan_id)
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Remediation plan '{plan_id}' not found",
        )
    return RemediationPlanResponse(**plan)


@router.post(
    "/plans/{plan_id}/approve",
    response_model=RemediationPlanResponse,
    summary="Approve a high-risk remediation plan",
)
def approve_plan(plan_id: str, payload: RemediationApprovalRequest):
    plan = remediation_repository.get_plan_by_id(plan_id)
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Remediation plan '{plan_id}' not found",
        )

    if plan["status"] != "pending_approval":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Plan '{plan_id}' is in status '{plan['status']}' and cannot be approved",
        )

    approved = remediation_repository.approve_plan(
        plan_id=plan_id,
        operator_name=payload.operator_name,
        comment=payload.comment,
    )
    return RemediationPlanResponse(**approved)


@router.post(
    "/plans/{plan_id}/reject",
    response_model=RemediationPlanResponse,
    summary="Reject a remediation plan",
)
def reject_plan(plan_id: str, payload: RemediationRejectRequest):
    plan = remediation_repository.get_plan_by_id(plan_id)
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Remediation plan '{plan_id}' not found",
        )

    if plan["status"] != "pending_approval":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Plan '{plan_id}' is in status '{plan['status']}' and cannot be rejected",
        )

    rejected = remediation_repository.reject_plan(
        plan_id=plan_id,
        operator_name=payload.operator_name,
        reason=payload.reason,
    )
    return RemediationPlanResponse(**rejected)


@router.post(
    "/plans/{plan_id}/execute",
    response_model=RemediationPlanResponse,
    summary="Execute an approved remediation plan",
)
def execute_remediation(
    plan_id: str,
    dry_run: bool = Query(False, description="Simulate without applying mutations"),
    operator_name: str = Query("operator", description="Operator identity"),
):
    try:
        executed = remediation_service.execute_plan(
            plan_id=plan_id,
            operator_name=operator_name,
            dry_run=dry_run,
        )
        return RemediationPlanResponse(**executed)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Remediation execution failed: {str(e)}",
        )


@router.get(
    "/audit-logs",
    response_model=RemediationAuditLogListResponse,
    summary="Retrieve remediation audit trail",
)
def list_audit_logs(
    plan_id: str | None = None,
    incident_id: str | None = None,
    limit: int = Query(50, ge=1, le=200),
):
    logs = remediation_repository.get_audit_logs(
        plan_id=plan_id,
        incident_id=incident_id,
        limit=limit,
    )
    return RemediationAuditLogListResponse(
        total=len(logs),
        items=[RemediationAuditLogResponse(**log) for log in logs],
    )


@router.get(
    "/kill-switch",
    response_model=RemediationKillSwitchResponse,
    summary="Get autonomous remediation kill switch and configuration status",
)
def get_kill_switch_status():
    active = is_kill_switch_active()
    return RemediationKillSwitchResponse(
        kill_switch_active=active,
        autonomous_enabled=settings.autonomous_remediation_enabled,
        max_autonomous_actions_per_hour=settings.max_autonomous_actions_per_hour,
        message="Kill switch ACTIVE: Autonomous remediations halted" if active else "Kill switch disengaged: Normal operation",
    )


@router.post(
    "/kill-switch/engage",
    response_model=RemediationKillSwitchResponse,
    summary="Engage emergency kill switch to immediately halt all autonomous remediations",
)
def engage_kill_switch():
    set_kill_switch(True)
    return RemediationKillSwitchResponse(
        kill_switch_active=True,
        autonomous_enabled=settings.autonomous_remediation_enabled,
        max_autonomous_actions_per_hour=settings.max_autonomous_actions_per_hour,
        message="EMERGENCY KILL SWITCH ENGAGED: All autonomous remediations immediately halted",
    )


@router.post(
    "/kill-switch/disengage",
    response_model=RemediationKillSwitchResponse,
    summary="Disengage emergency kill switch",
)
def disengage_kill_switch():
    set_kill_switch(False)
    return RemediationKillSwitchResponse(
        kill_switch_active=False,
        autonomous_enabled=settings.autonomous_remediation_enabled,
        max_autonomous_actions_per_hour=settings.max_autonomous_actions_per_hour,
        message="Emergency kill switch disengaged: Autonomous policy evaluation restored",
    )

