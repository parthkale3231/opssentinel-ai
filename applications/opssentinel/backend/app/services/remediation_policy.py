from datetime import datetime, timedelta, timezone
from typing import Any

from app.core.config import settings
from app.db import remediation_repository
from app.schemas.remediation import (
    RemediationActionType,
    RemediationExecutionMode,
    RemediationRiskLevel,
)

# Protected system namespaces where automated mutations are strictly prohibited
PROTECTED_NAMESPACES = {
    "kube-system",
    "kube-public",
    "kube-node-lease",
    "monitoring",
}

# Explicit allowlist of low-risk actions permitted for autonomous execution
AUTONOMOUS_ALLOWED_ACTIONS = {
    RemediationActionType.RESTART_WORKLOAD,
}

# Cooldown window per resource to prevent restart/remediation flapping
COOLDOWN_MINUTES = 5

# Maximum automated remediations on a single resource within an hour
MAX_HOURLY_REMEDIATIONS = 2

# Maximum replicas allowed for bounded auto-scaling
MAX_AUTO_SCALE_REPLICAS = 4

# Runtime kill switch state
_RUNTIME_KILL_SWITCH: bool | None = None


def is_kill_switch_active() -> bool:
    global _RUNTIME_KILL_SWITCH
    if _RUNTIME_KILL_SWITCH is not None:
        return _RUNTIME_KILL_SWITCH
    return settings.autonomous_emergency_kill_switch


def set_kill_switch(active: bool) -> None:
    global _RUNTIME_KILL_SWITCH
    _RUNTIME_KILL_SWITCH = active


def reset_kill_switch() -> None:
    global _RUNTIME_KILL_SWITCH
    _RUNTIME_KILL_SWITCH = None


def evaluate_remediation_policy(
    incident: dict[str, Any],
    diagnosis: dict[str, Any] | None = None,
    current_replicas: int = 1,
    custom_db_path: str | None = None,
) -> dict[str, Any]:
    """
    Evaluates safety policies, risk level, and blast radius for a given incident.
    Returns a validated remediation plan specification dictionary ready for persistence.
    """
    incident_id = incident["id"]
    namespace = incident.get("namespace") or "default"
    resource_type = incident.get("resource_type", "Pod")
    resource_name = incident.get("resource_name", "")
    rule_type = incident.get("rule_type", "")
    evidence = incident.get("evidence", {}) or {}

    safety_checks = []
    requires_approval = False
    risk_level = RemediationRiskLevel.LOW
    action_type = RemediationActionType.RESTART_WORKLOAD
    action_payload: dict[str, Any] = {}

    # 1. Namespace Protection Check
    if namespace.lower() in PROTECTED_NAMESPACES:
        safety_checks.append(f"Namespace '{namespace}' is protected; automated mutations blocked")
        requires_approval = True
        risk_level = RemediationRiskLevel.HIGH
    else:
        safety_checks.append(f"Namespace '{namespace}' passed protection check")

    # 2. Rule Type & Action Evaluation
    if rule_type in ("container_crash_loop_backoff", "pod_crashing", "repeated_restarts", "event_backoff"):
        action_type = RemediationActionType.RESTART_WORKLOAD
        if current_replicas >= 2:
            safety_checks.append(f"Workload has {current_replicas} replicas; rolling restart is non-disruptive")
            action_payload = {"strategy": "rollout_restart"}
            if risk_level != RemediationRiskLevel.HIGH:
                risk_level = RemediationRiskLevel.LOW
        else:
            safety_checks.append(f"Workload has single replica ({current_replicas}); restart may cause brief disruption")
            action_payload = {"strategy": "pod_delete_and_recreate"}
            if risk_level != RemediationRiskLevel.HIGH:
                risk_level = RemediationRiskLevel.MEDIUM

    elif rule_type in ("high_cpu_utilization", "cpu_throttling"):
        action_type = RemediationActionType.SCALE_REPLICAS
        target_replicas = min(current_replicas + 1, MAX_AUTO_SCALE_REPLICAS)
        action_payload = {
            "current_replicas": current_replicas,
            "target_replicas": target_replicas,
            "max_allowed": MAX_AUTO_SCALE_REPLICAS,
        }
        safety_checks.append(f"Bounded horizontal scaling: {current_replicas} -> {target_replicas} replicas (max: {MAX_AUTO_SCALE_REPLICAS})")
        if risk_level != RemediationRiskLevel.HIGH:
            risk_level = RemediationRiskLevel.MEDIUM

    elif rule_type in ("high_memory_utilization", "memory_oom_risk"):
        action_type = RemediationActionType.RESTART_WORKLOAD
        action_payload = {"strategy": "graceful_recycle"}
        safety_checks.append("Memory leak mitigation: graceful pod recycle with liveness checks")
        if risk_level != RemediationRiskLevel.HIGH:
            risk_level = RemediationRiskLevel.MEDIUM

    elif rule_type in ("deployment_unavailable", "progress_deadline_exceeded"):
        action_type = RemediationActionType.ROLLBACK_DEPLOYMENT
        action_payload = {"rollback_to_revision": 0}  # 0 indicates previous revision in k8s
        safety_checks.append("Deployment failure: rollback to previous known-good ReplicaSet")
        requires_approval = True
        risk_level = RemediationRiskLevel.HIGH

    elif rule_type in ("container_image_pull_backoff", "image_pull_backoff"):
        action_type = RemediationActionType.PATCH_IMAGE
        failed_image = evidence.get("image") or ""
        
        # Derive remediation image tag if suggested in diagnosis or known safe image
        suggested_image = None
        if diagnosis:
            for rem in diagnosis.get("recommended_remediation", []):
                if "docker.io/" in rem or "curlimages" in rem:
                    for token in rem.split():
                        if "docker.io/" in token:
                            suggested_image = token.strip("`'\",")
                            break

        if not suggested_image:
            # Fallback to local verified remediation image for simulation
            suggested_image = "docker.io/curlimages/curl:8.8.0"

        action_payload = {
            "failed_image": failed_image,
            "target_image": suggested_image,
            "container_name": evidence.get("container") or "workload",
        }
        safety_checks.append(f"ImagePullBackOff detected: replace '{failed_image}' with verified '{suggested_image}'")
        safety_checks.append("Image mutation requires human operator confirmation")
        requires_approval = True
        risk_level = RemediationRiskLevel.HIGH

    else:
        # Default fallback
        action_type = RemediationActionType.RESTART_WORKLOAD
        safety_checks.append(f"Generic rule '{rule_type}': fallback restart with human approval")
        requires_approval = True
        risk_level = RemediationRiskLevel.HIGH

    # 3. Anti-Flapping Cooldown & Hourly Limit Check
    past_plans, _ = remediation_repository.list_plans(
        incident_id=incident_id,
        limit=10,
        custom_path=custom_db_path,
    )

    now = datetime.now(timezone.utc)
    recent_hour_count = 0

    for plan in past_plans:
        created_str = plan.get("created_at")
        if not created_str:
            continue
        try:
            created_dt = datetime.fromisoformat(created_str)
            if created_dt.tzinfo is None:
                created_dt = created_dt.replace(tzinfo=timezone.utc)
        except Exception:
            continue

        delta = now - created_dt

        # Check cooldown (last 5 min)
        if delta < timedelta(minutes=COOLDOWN_MINUTES) and plan.get("status") in ("executing", "verifying", "succeeded"):
            safety_checks.append(f"Anti-flap cooldown active: resource modified {int(delta.total_seconds() / 60)}m ago (< {COOLDOWN_MINUTES}m)")
            requires_approval = True
            risk_level = RemediationRiskLevel.HIGH

        if delta < timedelta(hours=1) and plan.get("status") == "succeeded":
            recent_hour_count += 1

    if recent_hour_count >= MAX_HOURLY_REMEDIATIONS:
        safety_checks.append(f"Circuit breaker tripped: {recent_hour_count} successful remediations in last hour (max: {MAX_HOURLY_REMEDIATIONS})")
        requires_approval = True
        risk_level = RemediationRiskLevel.HIGH

    # 4. Risk Level Approval Enforcement
    if risk_level == RemediationRiskLevel.MEDIUM:
        requires_approval = True
        safety_checks.append("Medium-risk action requires human operator approval")
    elif risk_level == RemediationRiskLevel.HIGH:
        requires_approval = True
        safety_checks.append("High-risk action requires human operator approval")

    # 5. Concurrency Guard: Check for active plans on the same resource
    active_plan = remediation_repository.find_active_plan_for_resource(
        target_namespace=namespace,
        target_resource_type=resource_type,
        target_resource_name=resource_name,
        custom_path=custom_db_path,
    )
    if active_plan:
        safety_checks.append(
            f"Concurrency guard: Active remediation plan '{active_plan['id']}' is currently in progress for {resource_type}/{resource_name}"
        )
        requires_approval = True
        risk_level = RemediationRiskLevel.HIGH

    # 6. Emergency Kill Switch Guard
    if is_kill_switch_active():
        safety_checks.append("EMERGENCY KILL SWITCH ACTIVE: All autonomous execution immediately halted; human approval required")
        requires_approval = True

    # 7. Action Allowlist for Autonomous Execution
    if action_type not in AUTONOMOUS_ALLOWED_ACTIONS:
        safety_checks.append(f"Action '{action_type}' is not on the autonomous allowlist; human approval required")
        requires_approval = True

    # 8. Strict Maximum Automated Actions Per Hour
    recent_autonomous_count = remediation_repository.count_recent_autonomous_actions(
        hours=1,
        custom_path=custom_db_path,
    )
    if recent_autonomous_count >= settings.max_autonomous_actions_per_hour:
        safety_checks.append(
            f"Autonomous hourly rate limit reached: {recent_autonomous_count} actions in last hour "
            f"(max: {settings.max_autonomous_actions_per_hour}); human approval required"
        )
        requires_approval = True

    # Autonomous Mode Evaluation
    can_execute_autonomously = (
        not is_kill_switch_active()
        and not requires_approval
        and risk_level == RemediationRiskLevel.LOW
        and action_type in AUTONOMOUS_ALLOWED_ACTIONS
        and not active_plan
    )

    execution_mode = (
        RemediationExecutionMode.AUTONOMOUS
        if can_execute_autonomously
        else RemediationExecutionMode.MANUAL_APPROVAL
    )

    initial_status = "approved" if execution_mode == RemediationExecutionMode.AUTONOMOUS else "pending_approval"

    return {
        "incident_id": incident_id,
        "action_type": action_type,
        "risk_level": risk_level,
        "execution_mode": execution_mode,
        "target_namespace": namespace,
        "target_resource_type": resource_type,
        "target_resource_name": resource_name,
        "action_payload": action_payload,
        "safety_checks": safety_checks,
        "requires_approval": requires_approval,
        "status": initial_status,
    }
