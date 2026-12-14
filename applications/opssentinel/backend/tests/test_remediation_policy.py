import pytest
from app.db.database import init_db
from app.db import remediation_repository
from app.schemas.remediation import (
    RemediationActionType,
    RemediationExecutionMode,
    RemediationRiskLevel,
)
from app.services.remediation_policy import (
    evaluate_remediation_policy,
    PROTECTED_NAMESPACES,
)


@pytest.fixture
def test_db(tmp_path):
    db_file = str(tmp_path / "test_policy.db")
    init_db(db_file)
    return db_file


def test_policy_pod_crash_loop_multi_replica(test_db):
    incident = {
        "id": "inc-crash-multi",
        "namespace": "default",
        "resource_type": "Deployment",
        "resource_name": "api-service",
        "rule_type": "container_crash_loop_backoff",
        "evidence": {},
    }

    plan = evaluate_remediation_policy(incident, current_replicas=3, custom_db_path=test_db)

    assert plan["action_type"] == RemediationActionType.RESTART_WORKLOAD
    assert plan["risk_level"] == RemediationRiskLevel.LOW
    assert plan["execution_mode"] == RemediationExecutionMode.AUTONOMOUS
    assert plan["requires_approval"] is False
    assert plan["status"] == "approved"
    assert plan["action_payload"]["strategy"] == "rollout_restart"


def test_policy_pod_crash_loop_single_replica(test_db):
    incident = {
        "id": "inc-crash-single",
        "namespace": "default",
        "resource_type": "Deployment",
        "resource_name": "worker-service",
        "rule_type": "container_crash_loop_backoff",
        "evidence": {},
    }

    plan = evaluate_remediation_policy(incident, current_replicas=1, custom_db_path=test_db)

    assert plan["action_type"] == RemediationActionType.RESTART_WORKLOAD
    assert plan["risk_level"] == RemediationRiskLevel.MEDIUM
    assert plan["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL
    assert plan["status"] == "pending_approval"


def test_policy_protected_namespace_blocking(test_db):
    for ns in PROTECTED_NAMESPACES:
        incident = {
            "id": f"inc-{ns}",
            "namespace": ns,
            "resource_type": "DaemonSet",
            "resource_name": "kube-proxy",
            "rule_type": "container_crash_loop_backoff",
            "evidence": {},
        }

        plan = evaluate_remediation_policy(incident, current_replicas=3, custom_db_path=test_db)

        assert plan["risk_level"] == RemediationRiskLevel.HIGH
        assert plan["requires_approval"] is True
        assert plan["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL
        assert any("protected" in c for c in plan["safety_checks"])


def test_policy_bounded_scaling(test_db):
    incident = {
        "id": "inc-cpu-high",
        "namespace": "default",
        "resource_type": "Deployment",
        "resource_name": "payment-api",
        "rule_type": "high_cpu_utilization",
        "evidence": {"cpu_percent": 88.5},
    }

    plan = evaluate_remediation_policy(incident, current_replicas=2, custom_db_path=test_db)

    assert plan["action_type"] == RemediationActionType.SCALE_REPLICAS
    assert plan["risk_level"] == RemediationRiskLevel.MEDIUM
    assert plan["action_payload"]["target_replicas"] == 3
    assert plan["action_payload"]["max_allowed"] == 4


def test_policy_image_pull_backoff_with_diagnosis(test_db):
    incident = {
        "id": "inc-image-pull-lab",
        "namespace": "opssentinel-lab",
        "resource_type": "Deployment",
        "resource_name": "simulation-workload",
        "rule_type": "container_image_pull_backoff",
        "evidence": {
            "container": "simulation",
            "image": "opssentinel-registry.invalid/demo/bad-image:v1.0.0",
        },
    }
    diagnosis = {
        "probable_root_cause": "Invalid container image registry hostname",
        "recommended_remediation": [
            "Verify image registry DNS",
            "Update deployment image to `docker.io/curlimages/curl:8.8.0`",
        ],
    }

    plan = evaluate_remediation_policy(incident, diagnosis=diagnosis, custom_db_path=test_db)

    assert plan["action_type"] == RemediationActionType.PATCH_IMAGE
    assert plan["risk_level"] == RemediationRiskLevel.HIGH
    assert plan["requires_approval"] is True
    assert plan["execution_mode"] == RemediationExecutionMode.MANUAL_APPROVAL
    assert plan["action_payload"]["target_image"] == "docker.io/curlimages/curl:8.8.0"
    assert plan["action_payload"]["container_name"] == "simulation"


def test_policy_anti_flapping_cooldown(test_db):
    incident_id = "inc-cooldown-test"
    incident = {
        "id": incident_id,
        "namespace": "default",
        "resource_type": "Deployment",
        "resource_name": "flapping-service",
        "rule_type": "container_crash_loop_backoff",
        "evidence": {},
    }

    # Record a plan that succeeded 1 minute ago
    remediation_repository.create_plan(
        incident_id=incident_id,
        action_type=RemediationActionType.RESTART_WORKLOAD,
        risk_level=RemediationRiskLevel.LOW,
        execution_mode=RemediationExecutionMode.AUTONOMOUS,
        target_namespace="default",
        target_resource_type="Deployment",
        target_resource_name="flapping-service",
        status="succeeded",
        custom_path=test_db,
    )

    # Re-evaluate
    plan = evaluate_remediation_policy(incident, current_replicas=3, custom_db_path=test_db)

    assert plan["requires_approval"] is True
    assert plan["risk_level"] == RemediationRiskLevel.HIGH
    assert any("Anti-flap cooldown active" in check for check in plan["safety_checks"])
