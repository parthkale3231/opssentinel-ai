import pytest
from app.db.database import init_db
from app.db import remediation_repository
from app.schemas.remediation import (
    RemediationActionType,
    RemediationExecutionMode,
    RemediationPlanResponse,
    RemediationRiskLevel,
    RemediationStatus,
)


@pytest.fixture
def test_db(tmp_path):
    db_file = str(tmp_path / "test_remediation.db")
    init_db(db_file)
    return db_file


def test_create_and_get_plan(test_db):
    plan = remediation_repository.create_plan(
        incident_id="inc-12345",
        action_type=RemediationActionType.RESTART_WORKLOAD,
        risk_level=RemediationRiskLevel.LOW,
        execution_mode=RemediationExecutionMode.AUTONOMOUS,
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="demostore-api",
        action_payload={"strategy": "rolling_restart"},
        safety_checks=["replicas >= 2", "namespace_not_protected"],
        requires_approval=False,
        status=RemediationStatus.PENDING_APPROVAL,
        custom_path=test_db,
    )

    assert plan is not None
    assert plan["id"].startswith("rem-")
    assert plan["incident_id"] == "inc-12345"
    assert plan["action_type"] == RemediationActionType.RESTART_WORKLOAD
    assert plan["risk_level"] == RemediationRiskLevel.LOW
    assert plan["action_payload"] == {"strategy": "rolling_restart"}
    assert plan["safety_checks"] == ["replicas >= 2", "namespace_not_protected"]
    assert plan["requires_approval"] is False

    # Verify Pydantic validation
    pydantic_plan = RemediationPlanResponse(**plan)
    assert pydantic_plan.id == plan["id"]

    # Verify audit log was created
    logs = remediation_repository.get_audit_logs(plan_id=plan["id"], custom_path=test_db)
    assert len(logs) == 1
    assert logs[0]["event_type"] == "plan_created"


def test_approve_plan(test_db):
    plan = remediation_repository.create_plan(
        incident_id="inc-image-pull",
        action_type=RemediationActionType.PATCH_IMAGE,
        risk_level=RemediationRiskLevel.HIGH,
        execution_mode=RemediationExecutionMode.MANUAL_APPROVAL,
        target_namespace="opssentinel-lab",
        target_resource_type="Deployment",
        target_resource_name="simulation-workload",
        action_payload={"new_image": "docker.io/curlimages/curl:8.8.0"},
        safety_checks=["image_cached_locally"],
        requires_approval=True,
        status=RemediationStatus.PENDING_APPROVAL,
        custom_path=test_db,
    )

    # Approve
    approved = remediation_repository.approve_plan(
        plan_id=plan["id"],
        operator_name="sre-alice",
        comment="Image verified locally",
        custom_path=test_db,
    )

    assert approved["status"] == RemediationStatus.APPROVED
    assert approved["approved_by"] == "sre-alice"
    assert approved["approved_at"] is not None

    logs = remediation_repository.get_audit_logs(plan_id=plan["id"], custom_path=test_db)
    assert len(logs) == 2
    assert logs[0]["event_type"] == "plan_approved"
    assert "sre-alice" in logs[0]["details"]


def test_reject_plan(test_db):
    plan = remediation_repository.create_plan(
        incident_id="inc-risky",
        action_type=RemediationActionType.ROLLBACK_DEPLOYMENT,
        risk_level=RemediationRiskLevel.HIGH,
        execution_mode=RemediationExecutionMode.MANUAL_APPROVAL,
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="unstable-app",
        requires_approval=True,
        status=RemediationStatus.PENDING_APPROVAL,
        custom_path=test_db,
    )

    rejected = remediation_repository.reject_plan(
        plan_id=plan["id"],
        operator_name="sre-bob",
        reason="Rollback target version unknown",
        custom_path=test_db,
    )

    assert rejected["status"] == RemediationStatus.REJECTED
    assert rejected["rejected_by"] == "sre-bob"
    assert rejected["rejected_at"] is not None

    logs = remediation_repository.get_audit_logs(plan_id=plan["id"], custom_path=test_db)
    assert len(logs) == 2
    assert logs[0]["event_type"] == "plan_rejected"
    assert "Rollback target version unknown" in logs[0]["details"]


def test_update_plan_execution_lifecycle(test_db):
    plan = remediation_repository.create_plan(
        incident_id="inc-lifecycle",
        action_type=RemediationActionType.SCALE_REPLICAS,
        risk_level=RemediationRiskLevel.MEDIUM,
        execution_mode=RemediationExecutionMode.AUTONOMOUS,
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="api",
        action_payload={"replicas": 3},
        status=RemediationStatus.APPROVED,
        custom_path=test_db,
    )

    # 1. Start execution
    executing = remediation_repository.update_plan_status(
        plan["id"],
        status=RemediationStatus.EXECUTING,
        custom_path=test_db,
    )
    assert executing["status"] == RemediationStatus.EXECUTING
    assert executing["executed_at"] is not None

    # 2. Complete execution & start verification
    verifying = remediation_repository.update_plan_status(
        plan["id"],
        status=RemediationStatus.VERIFYING,
        execution_output="Scaled deployment api replicas from 1 to 3",
        custom_path=test_db,
    )
    assert verifying["status"] == RemediationStatus.VERIFYING
    assert "Scaled deployment" in verifying["execution_output"]

    # 3. Mark succeeded with verification passed
    succeeded = remediation_repository.update_plan_status(
        plan["id"],
        status=RemediationStatus.SUCCEEDED,
        verification_status="passed",
        custom_path=test_db,
    )
    assert succeeded["status"] == RemediationStatus.SUCCEEDED
    assert succeeded["verification_status"] == "passed"
    assert succeeded["completed_at"] is not None


def test_list_and_filter_plans(test_db):
    remediation_repository.create_plan(
        incident_id="inc-1",
        action_type=RemediationActionType.RESTART_WORKLOAD,
        risk_level=RemediationRiskLevel.LOW,
        execution_mode=RemediationExecutionMode.AUTONOMOUS,
        target_namespace="prod",
        target_resource_type="Deployment",
        target_resource_name="frontend",
        status=RemediationStatus.PENDING_APPROVAL,
        custom_path=test_db,
    )

    remediation_repository.create_plan(
        incident_id="inc-2",
        action_type=RemediationActionType.SCALE_REPLICAS,
        risk_level=RemediationRiskLevel.MEDIUM,
        execution_mode=RemediationExecutionMode.AUTONOMOUS,
        target_namespace="staging",
        target_resource_type="Deployment",
        target_resource_name="backend",
        status=RemediationStatus.SUCCEEDED,
        custom_path=test_db,
    )

    # Filter by status
    pending, count_pending = remediation_repository.list_plans(
        status=RemediationStatus.PENDING_APPROVAL, custom_path=test_db
    )
    assert count_pending == 1
    assert pending[0]["incident_id"] == "inc-1"

    # Filter by namespace
    staging, count_staging = remediation_repository.list_plans(
        target_namespace="staging", custom_path=test_db
    )
    assert count_staging == 1
    assert staging[0]["incident_id"] == "inc-2"

    # Filter all
    all_plans, count_all = remediation_repository.list_plans(custom_path=test_db)
    assert count_all == 2
