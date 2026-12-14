from datetime import datetime, timezone
from typing import Any

from app.core.config import settings
from app.db import incident_repository, diagnosis_repository, remediation_repository
from app.schemas.remediation import RemediationExecutionMode, RemediationStatus
from app.services.remediation_policy import evaluate_remediation_policy, is_kill_switch_active
from app.services.remediation_executor import execute_remediation_plan
from app.services.verification_service import verify_workload_recovery
from app.services.kubernetes import get_clients


def create_remediation_plan_for_incident(
    incident_id: str,
    custom_db_path: str | None = None,
) -> dict[str, Any]:
    incident = incident_repository.get_incident(incident_id, custom_path=custom_db_path)
    if not incident:
        raise ValueError(f"Incident '{incident_id}' not found")

    diagnosis = diagnosis_repository.get_diagnosis_by_incident_id(incident_id, custom_path=custom_db_path)

    # Determine current replicas if deployment
    current_replicas = 1
    resource_type = incident.get("resource_type", "")
    resource_name = incident.get("resource_name", "")
    namespace = incident.get("namespace") or "default"

    if resource_type.lower() in ("deployment", "deploy") and resource_name:
        try:
            dep = get_clients()["apps"].read_namespaced_deployment(name=resource_name, namespace=namespace)
            current_replicas = dep.spec.replicas or 1
        except Exception:
            current_replicas = 1

    plan_spec = evaluate_remediation_policy(
        incident=incident,
        diagnosis=diagnosis,
        current_replicas=current_replicas,
        custom_db_path=custom_db_path,
    )

    plan = remediation_repository.create_plan(
        incident_id=incident_id,
        action_type=plan_spec["action_type"],
        risk_level=plan_spec["risk_level"],
        execution_mode=plan_spec["execution_mode"],
        target_namespace=plan_spec["target_namespace"],
        target_resource_type=plan_spec["target_resource_type"],
        target_resource_name=plan_spec["target_resource_name"],
        action_payload=plan_spec["action_payload"],
        safety_checks=plan_spec["safety_checks"],
        requires_approval=plan_spec["requires_approval"],
        status=plan_spec["status"],
        custom_path=custom_db_path,
    )

    # If autonomous and low-risk, execute automatically ONLY IF enabled and kill switch not active!
    if (
        plan_spec["execution_mode"] == RemediationExecutionMode.AUTONOMOUS
        and not plan_spec["requires_approval"]
        and settings.autonomous_remediation_enabled
        and not is_kill_switch_active()
    ):
        return execute_plan(
            plan_id=plan["id"],
            operator_name="autonomous_engine",
            custom_db_path=custom_db_path,
        )

    return plan


def execute_plan(
    plan_id: str,
    operator_name: str = "operator",
    dry_run: bool = False,
    custom_db_path: str | None = None,
    k8s_clients: dict[str, Any] | None = None,
) -> dict[str, Any]:
    plan = remediation_repository.get_plan_by_id(plan_id, custom_path=custom_db_path)
    if not plan:
        raise ValueError(f"Remediation plan '{plan_id}' not found")

    # Guard: only approved or autonomous plans can be executed
    if plan["status"] not in ("approved", "pending_approval") and not (
        plan["execution_mode"] == RemediationExecutionMode.AUTONOMOUS and plan["status"] == "approved"
    ):
        raise ValueError(f"Plan '{plan_id}' is in status '{plan['status']}' and cannot be executed")

    # Guard: Concurrency check across active plans on the same resource
    active_concurrent = remediation_repository.find_active_plan_for_resource(
        target_namespace=plan["target_namespace"],
        target_resource_type=plan["target_resource_type"],
        target_resource_name=plan["target_resource_name"],
        exclude_plan_id=plan["id"],
        custom_path=custom_db_path,
    )
    if active_concurrent:
        msg = (
            f"Concurrency conflict: Plan '{active_concurrent['id']}' is already in progress "
            f"for {plan['target_resource_type']}/{plan['target_resource_name']} in namespace '{plan['target_namespace']}'"
        )
        remediation_repository.record_audit_log(
            plan_id=plan_id,
            incident_id=plan["incident_id"],
            event_type="concurrency_conflict",
            actor=operator_name,
            details=msg,
            custom_path=custom_db_path,
        )
        raise ValueError(msg)

    # Guard: Autonomous-specific execution validation
    if plan["execution_mode"] == RemediationExecutionMode.AUTONOMOUS:
        if is_kill_switch_active():
            msg = "Emergency kill switch is active: all autonomous execution is halted"
            remediation_repository.record_audit_log(
                plan_id=plan_id,
                incident_id=plan["incident_id"],
                event_type="kill_switch_blocked",
                actor=operator_name,
                details=msg,
                custom_path=custom_db_path,
            )
            remediation_repository.update_plan_status(
                plan_id=plan_id,
                status=RemediationStatus.FAILED,
                execution_output=msg,
                custom_path=custom_db_path,
            )
            raise ValueError(msg)

        if not settings.autonomous_remediation_enabled:
            msg = "Autonomous remediation is globally disabled"
            remediation_repository.record_audit_log(
                plan_id=plan_id,
                incident_id=plan["incident_id"],
                event_type="autonomous_disabled_blocked",
                actor=operator_name,
                details=msg,
                custom_path=custom_db_path,
            )
            remediation_repository.update_plan_status(
                plan_id=plan_id,
                status=RemediationStatus.FAILED,
                execution_output=msg,
                custom_path=custom_db_path,
            )
            raise ValueError(msg)

    # 1. Transition to EXECUTING
    remediation_repository.update_plan_status(
        plan_id=plan_id,
        status=RemediationStatus.EXECUTING,
        custom_path=custom_db_path,
    )
    remediation_repository.record_audit_log(
        plan_id=plan_id,
        incident_id=plan["incident_id"],
        event_type="execution_started",
        actor=operator_name,
        details=f"Started execution of {plan['action_type']} (dry_run={dry_run})",
        custom_path=custom_db_path,
    )

    # 2. Execute mutation
    result = execute_remediation_plan(plan, dry_run=dry_run, k8s_clients=k8s_clients)

    if not result.get("success"):
        # Execution failure
        remediation_repository.update_plan_status(
            plan_id=plan_id,
            status=RemediationStatus.FAILED,
            execution_output=result.get("output"),
            verification_status="failed",
            custom_path=custom_db_path,
        )
        remediation_repository.record_audit_log(
            plan_id=plan_id,
            incident_id=plan["incident_id"],
            event_type="execution_failed",
            actor=operator_name,
            details=f"Execution failed: {result.get('output')}",
            custom_path=custom_db_path,
        )
        return remediation_repository.get_plan_by_id(plan_id, custom_path=custom_db_path)  # type: ignore

    if dry_run:
        remediation_repository.update_plan_status(
            plan_id=plan_id,
            status=RemediationStatus.SUCCEEDED,
            execution_output=result.get("output"),
            verification_status="passed",
            custom_path=custom_db_path,
        )
        return remediation_repository.get_plan_by_id(plan_id, custom_path=custom_db_path)  # type: ignore

    # 3. Transition to VERIFYING
    remediation_repository.update_plan_status(
        plan_id=plan_id,
        status=RemediationStatus.VERIFYING,
        execution_output=result.get("output"),
        custom_path=custom_db_path,
    )
    remediation_repository.record_audit_log(
        plan_id=plan_id,
        incident_id=plan["incident_id"],
        event_type="execution_completed",
        actor=operator_name,
        details=f"Cluster mutation applied. Verifying workload recovery...",
        custom_path=custom_db_path,
    )

    # 4. Run Live Verification Check
    verify_result = verify_workload_recovery(
        namespace=plan["target_namespace"],
        resource_type=plan["target_resource_type"],
        resource_name=plan["target_resource_name"],
        k8s_clients=k8s_clients,
    )

    if verify_result.get("verified"):
        # Succeeded!
        final_output = f"{result.get('output')}\n{verify_result.get('message')}"
        remediation_repository.update_plan_status(
            plan_id=plan_id,
            status=RemediationStatus.SUCCEEDED,
            execution_output=final_output,
            verification_status="passed",
            custom_path=custom_db_path,
        )
        remediation_repository.record_audit_log(
            plan_id=plan_id,
            incident_id=plan["incident_id"],
            event_type="verification_passed",
            actor="verification_service",
            details=verify_result.get("message", "Workload healthy"),
            custom_path=custom_db_path,
        )

        # Automatically resolve the incident!
        incident_repository.update_incident_status(plan["incident_id"], "resolved", custom_path=custom_db_path)
        remediation_repository.record_audit_log(
            plan_id=plan_id,
            incident_id=plan["incident_id"],
            event_type="incident_auto_resolved",
            actor="remediation_engine",
            details=f"Incident '{plan['incident_id']}' automatically resolved following verified recovery.",
            custom_path=custom_db_path,
        )
    else:
        # Verification failed or timed out
        final_output = f"{result.get('output')}\nVerification Warning: {verify_result.get('message')}"
        remediation_repository.update_plan_status(
            plan_id=plan_id,
            status=RemediationStatus.FAILED,
            execution_output=final_output,
            verification_status="failed",
            custom_path=custom_db_path,
        )
        remediation_repository.record_audit_log(
            plan_id=plan_id,
            incident_id=plan["incident_id"],
            event_type="verification_failed",
            actor="verification_service",
            details=verify_result.get("message", "Recovery verification timed out"),
            custom_path=custom_db_path,
        )

    return remediation_repository.get_plan_by_id(plan_id, custom_path=custom_db_path)  # type: ignore
