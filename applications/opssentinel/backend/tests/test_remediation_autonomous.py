import os
from unittest.mock import MagicMock, patch
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.db.database import init_db
from app.db import incident_repository, remediation_repository
from app.schemas.remediation import (
    RemediationActionType,
    RemediationExecutionMode,
    RemediationRiskLevel,
    RemediationStatus,
)
from app.services import remediation_service
from app.services.remediation_policy import (
    evaluate_remediation_policy,
    is_kill_switch_active,
    set_kill_switch,
    reset_kill_switch,
)


@pytest.fixture
def test_db(tmp_path):
    db_file = str(tmp_path / "test_autonomous.db")
    init_db(db_file)
    with patch.dict(os.environ, {"INCIDENTS_DB_PATH": db_file}):
        yield db_file


@pytest.fixture(autouse=True)
def cleanup_kill_switch():
    reset_kill_switch()
    yield
    reset_kill_switch()


@pytest.fixture
def client(test_db):
    with patch("app.db.database.get_db_path", return_value=test_db):
        with TestClient(app) as tc:
            yield tc


def test_autonomous_disabled_by_default(test_db):
    # Requirement 1: Default must be OFF
    assert settings.autonomous_remediation_enabled is False

    inc = incident_repository.create_incident(
        fingerprint="fp-lowrisk-multi",
        title="CrashLoop on multi-replica deployment",
        description="Pod crashing in multi-replica deployment",
        severity="medium",
        namespace="default",
        resource_type="Deployment",
        resource_name="web-frontend",
        rule_type="container_crash_loop_backoff",
        evidence={},
        custom_path=test_db,
    )

    mock_dep = MagicMock()
    mock_dep.spec.replicas = 3
    mock_k8s = {"apps": MagicMock(), "core": MagicMock(), "version": MagicMock()}
    mock_k8s["apps"].read_namespaced_deployment.return_value = mock_dep

    with patch("app.services.remediation_service.get_clients", return_value=mock_k8s):
        plan = remediation_service.create_remediation_plan_for_incident(
            incident_id=inc["id"],
            custom_db_path=test_db,
        )

        # When disabled by default, plan must NOT be automatically executed
        assert plan["risk_level"] == RemediationRiskLevel.LOW
        assert plan["executed_at"] is None
        assert plan["verification_status"] == "pending"

        # Attempting to execute autonomously while globally disabled must fail
        with pytest.raises(ValueError, match="globally disabled"):
            remediation_service.execute_plan(
                plan_id=plan["id"],
                operator_name="autonomous_engine",
                custom_db_path=test_db,
            )


def test_autonomous_allowed_low_risk_action_when_enabled(test_db):
    # Requirements 2 & 8: Explicitly whitelisted LOW-risk action executes automatically and records audit
    with patch.object(settings, "autonomous_remediation_enabled", True), \
         patch.object(settings, "autonomous_emergency_kill_switch", False):

        inc = incident_repository.create_incident(
            fingerprint="fp-auto-success",
            title="CrashLoop on 3-replica backend",
            description="Container crashed, rolling restart safe",
            severity="medium",
            namespace="default",
            resource_type="Deployment",
            resource_name="api-backend",
            rule_type="container_crash_loop_backoff",
            evidence={},
            custom_path=test_db,
        )

        # Mock k8s deployment inspection to report 3 replicas
        mock_dep = MagicMock()
        mock_dep.spec.replicas = 3
        mock_k8s = {"apps": MagicMock(), "core": MagicMock(), "version": MagicMock()}
        mock_k8s["apps"].read_namespaced_deployment.return_value = mock_dep

        # Mock execution and verification
        mock_exec_result = {"success": True, "output": "Triggered rollout restart"}
        mock_verify_result = {"verified": True, "message": "Deployment healthy and running"}

        with patch("app.services.remediation_service.get_clients", return_value=mock_k8s), \
             patch("app.services.remediation_service.execute_remediation_plan", return_value=mock_exec_result), \
             patch("app.services.remediation_service.verify_workload_recovery", return_value=mock_verify_result):

            executed_plan = remediation_service.create_remediation_plan_for_incident(
                incident_id=inc["id"],
                custom_db_path=test_db,
            )

            # Proved: Plan automatically executed, verified, and succeeded
            assert executed_plan["status"] == RemediationStatus.SUCCEEDED
            assert executed_plan["verification_status"] == "passed"
            assert executed_plan["execution_mode"] == RemediationExecutionMode.AUTONOMOUS
            assert executed_plan["risk_level"] == RemediationRiskLevel.LOW

            # Proved: Incident was automatically resolved
            inc_post = incident_repository.get_incident(inc["id"], custom_path=test_db)
            assert inc_post["status"] == "resolved"

            # Proved: Audit trail contains complete lifecycle
            audit_logs = remediation_repository.get_audit_logs(plan_id=executed_plan["id"], custom_path=test_db)
            event_types = [log["event_type"] for log in audit_logs]
            assert "plan_created" in event_types
            assert "execution_started" in event_types
            assert "execution_completed" in event_types
            assert "verification_passed" in event_types
            assert "incident_auto_resolved" in event_types


def test_medium_risk_actions_require_human_approval(test_db):
    # Requirement 3: Medium-risk actions must continue requiring human approval even if autonomous is ON
    with patch.object(settings, "autonomous_remediation_enabled", True):
        # Single-replica workload has MEDIUM risk
        inc = incident_repository.create_incident(
            fingerprint="fp-single-replica",
            title="CrashLoop on single replica workload",
            description="Single replica restart causes brief outage",
            severity="medium",
            namespace="default",
            resource_type="Deployment",
            resource_name="single-worker",
            rule_type="container_crash_loop_backoff",
            evidence={},
            custom_path=test_db,
        )

        mock_dep = MagicMock()
        mock_dep.spec.replicas = 1
        mock_k8s = {"apps": MagicMock(), "core": MagicMock(), "version": MagicMock()}
        mock_k8s["apps"].read_namespaced_deployment.return_value = mock_dep

        with patch("app.services.remediation_service.get_clients", return_value=mock_k8s):
            plan = remediation_service.create_remediation_plan_for_incident(
                incident_id=inc["id"],
                custom_db_path=test_db,
            )

            assert plan["risk_level"] == RemediationRiskLevel.MEDIUM
            assert plan["requires_approval"] is True
            assert plan["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL
            assert plan["status"] == RemediationStatus.PENDING_APPROVAL
            assert plan["executed_at"] is None


def test_high_risk_actions_never_execute_autonomously(test_db):
    # Requirement 4: High-risk actions must NEVER execute automatically
    with patch.object(settings, "autonomous_remediation_enabled", True):
        inc = incident_repository.create_incident(
            fingerprint="fp-image-pull",
            title="ImagePullBackOff on core service",
            description="Image tag invalid",
            severity="high",
            namespace="default",
            resource_type="Deployment",
            resource_name="core-api",
            rule_type="container_image_pull_backoff",
            evidence={"image": "invalid/img:v1", "container": "app"},
            custom_path=test_db,
        )

        plan = remediation_service.create_remediation_plan_for_incident(
            incident_id=inc["id"],
            custom_db_path=test_db,
        )

        assert plan["risk_level"] == RemediationRiskLevel.HIGH
        assert plan["requires_approval"] is True
        assert plan["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL
        assert plan["status"] == RemediationStatus.PENDING_APPROVAL
        assert plan["executed_at"] is None


def test_concurrency_guard_blocks_duplicate_remediation(test_db):
    # Requirement 7: Prevent duplicate concurrent remediation plans for the same resource
    inc1 = incident_repository.create_incident(
        fingerprint="fp-conc-1",
        title="Incident 1 on web-dep",
        description="First incident",
        severity="medium",
        namespace="default",
        resource_type="Deployment",
        resource_name="web-dep",
        rule_type="repeated_restarts",
        evidence={},
        custom_path=test_db,
    )

    plan1 = remediation_repository.create_plan(
        incident_id=inc1["id"],
        action_type=RemediationActionType.RESTART_WORKLOAD,
        risk_level=RemediationRiskLevel.LOW,
        execution_mode="manual_approval",
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="web-dep",
        action_payload={},
        safety_checks=[],
        status="executing",  # Active!
        custom_path=test_db,
    )

    # Incident 2 on the exact same resource
    inc2 = incident_repository.create_incident(
        fingerprint="fp-conc-2",
        title="Incident 2 on web-dep",
        description="Second incident while first is active",
        severity="medium",
        namespace="default",
        resource_type="Deployment",
        resource_name="web-dep",
        rule_type="repeated_restarts",
        evidence={},
        custom_path=test_db,
    )

    # Policy evaluation must detect concurrency conflict and flag it
    plan2_spec = evaluate_remediation_policy(inc2, current_replicas=3, custom_db_path=test_db)
    assert any("Concurrency guard" in sc for sc in plan2_spec["safety_checks"])
    assert plan2_spec["requires_approval"] is True
    assert plan2_spec["risk_level"] == RemediationRiskLevel.HIGH
    assert plan2_spec["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL

    # Direct execution attempt must be blocked with ValueError
    plan2 = remediation_repository.create_plan(
        incident_id=inc2["id"],
        action_type=RemediationActionType.RESTART_WORKLOAD,
        risk_level=RemediationRiskLevel.HIGH,
        execution_mode="manual_approval",
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="web-dep",
        action_payload={},
        safety_checks=[],
        status="approved",
        custom_path=test_db,
    )

    with pytest.raises(ValueError, match="Concurrency conflict"):
        remediation_service.execute_plan(plan2["id"], custom_db_path=test_db)


def test_emergency_kill_switch(test_db):
    # Requirement 10: Emergency kill switch disables autonomous execution immediately
    set_kill_switch(True)
    assert is_kill_switch_active() is True

    with patch.object(settings, "autonomous_remediation_enabled", True):
        inc = incident_repository.create_incident(
            fingerprint="fp-kill-switch",
            title="CrashLoop under kill switch",
            description="Testing kill switch",
            severity="medium",
            namespace="default",
            resource_type="Deployment",
            resource_name="api-kill",
            rule_type="container_crash_loop_backoff",
            evidence={},
            custom_path=test_db,
        )

        plan_spec = evaluate_remediation_policy(inc, current_replicas=3, custom_db_path=test_db)
        assert any("EMERGENCY KILL SWITCH ACTIVE" in sc for sc in plan_spec["safety_checks"])
        assert plan_spec["requires_approval"] is True
        assert plan_spec["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL

        # If an autonomous plan already existed, execute_plan must reject it
        plan = remediation_repository.create_plan(
            incident_id=inc["id"],
            action_type=RemediationActionType.RESTART_WORKLOAD,
            risk_level=RemediationRiskLevel.LOW,
            execution_mode="autonomous",
            target_namespace="default",
            target_resource_type="Deployment",
            target_resource_name="api-kill",
            action_payload={},
            safety_checks=[],
            status="approved",
            custom_path=test_db,
        )

        with pytest.raises(ValueError, match="Emergency kill switch is active"):
            remediation_service.execute_plan(plan["id"], custom_db_path=test_db)


def test_autonomous_hourly_rate_limit(test_db):
    # Requirement 6: Strict maximum automated actions per hour
    with patch.object(settings, "autonomous_remediation_enabled", True), \
         patch.object(settings, "max_autonomous_actions_per_hour", 2):

        inc = incident_repository.create_incident(
            fingerprint="fp-rate-limit-seed",
            title="Seed incident",
            description="Seed",
            severity="low",
            namespace="default",
            resource_type="Deployment",
            resource_name="seed-dep",
            rule_type="repeated_restarts",
            evidence={},
            custom_path=test_db,
        )

        # Seed 2 successful autonomous plans
        for i in range(2):
            remediation_repository.create_plan(
                incident_id=inc["id"],
                action_type=RemediationActionType.RESTART_WORKLOAD,
                risk_level=RemediationRiskLevel.LOW,
                execution_mode="autonomous",
                target_namespace="default",
                target_resource_type="Deployment",
                target_resource_name=f"dep-{i}",
                action_payload={},
                safety_checks=[],
                status="succeeded",
                custom_path=test_db,
            )

        # Now evaluate 3rd plan: must exceed rate limit
        inc3 = incident_repository.create_incident(
            fingerprint="fp-rate-limit-target",
            title="Target incident",
            description="Exceeds hourly limit",
            severity="medium",
            namespace="default",
            resource_type="Deployment",
            resource_name="target-dep",
            rule_type="container_crash_loop_backoff",
            evidence={},
            custom_path=test_db,
        )

        plan_spec = evaluate_remediation_policy(inc3, current_replicas=3, custom_db_path=test_db)
        assert any("Autonomous hourly rate limit reached" in sc for sc in plan_spec["safety_checks"])
        assert plan_spec["requires_approval"] is True
        assert plan_spec["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL


def test_failed_execution_does_not_resolve_incident(test_db):
    # Requirement 9: Failed execution must NOT automatically resolve the incident
    inc = incident_repository.create_incident(
        fingerprint="fp-fail-exec",
        title="Failing execution incident",
        description="Fails",
        severity="medium",
        namespace="default",
        resource_type="Deployment",
        resource_name="fail-dep",
        rule_type="repeated_restarts",
        evidence={},
        custom_path=test_db,
    )

    plan = remediation_repository.create_plan(
        incident_id=inc["id"],
        action_type=RemediationActionType.RESTART_WORKLOAD,
        risk_level=RemediationRiskLevel.LOW,
        execution_mode="manual_approval",
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="fail-dep",
        action_payload={},
        safety_checks=[],
        status="approved",
        custom_path=test_db,
    )

    with patch("app.services.remediation_service.execute_remediation_plan", return_value={"success": False, "output": "Mutation failed"}):
        executed = remediation_service.execute_plan(plan["id"], custom_db_path=test_db)
        assert executed["status"] == RemediationStatus.FAILED
        assert executed["verification_status"] == "failed"

        # Incident MUST remain unresolved
        inc_post = incident_repository.get_incident(inc["id"], custom_path=test_db)
        assert inc_post["status"] == "open"


def test_failed_verification_does_not_resolve_incident(test_db):
    # Requirement 9: Failed verification must NOT automatically resolve the incident
    inc = incident_repository.create_incident(
        fingerprint="fp-fail-verify",
        title="Failing verification incident",
        description="Fails verification",
        severity="medium",
        namespace="default",
        resource_type="Deployment",
        resource_name="fail-verify-dep",
        rule_type="repeated_restarts",
        evidence={},
        custom_path=test_db,
    )

    plan = remediation_repository.create_plan(
        incident_id=inc["id"],
        action_type=RemediationActionType.RESTART_WORKLOAD,
        risk_level=RemediationRiskLevel.LOW,
        execution_mode="manual_approval",
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="fail-verify-dep",
        action_payload={},
        safety_checks=[],
        status="approved",
        custom_path=test_db,
    )

    with patch("app.services.remediation_service.execute_remediation_plan", return_value={"success": True, "output": "Mutation ok"}), \
         patch("app.services.remediation_service.verify_workload_recovery", return_value={"verified": False, "message": "CrashLoopBackOff"}):

        executed = remediation_service.execute_plan(plan["id"], custom_db_path=test_db)
        assert executed["status"] == RemediationStatus.FAILED
        assert executed["verification_status"] == "failed"

        # Incident MUST remain unresolved
        inc_post = incident_repository.get_incident(inc["id"], custom_path=test_db)
        assert inc_post["status"] == "open"


def test_kill_switch_api_endpoints(client):
    # Test GET kill switch
    resp = client.get("/api/v1/remediations/kill-switch")
    assert resp.status_code == 200
    assert resp.json()["kill_switch_active"] is False

    # Test POST engage
    resp = client.post("/api/v1/remediations/kill-switch/engage")
    assert resp.status_code == 200
    assert resp.json()["kill_switch_active"] is True
    assert is_kill_switch_active() is True

    # Test POST disengage
    resp = client.post("/api/v1/remediations/kill-switch/disengage")
    assert resp.status_code == 200
    assert resp.json()["kill_switch_active"] is False
    assert is_kill_switch_active() is False
