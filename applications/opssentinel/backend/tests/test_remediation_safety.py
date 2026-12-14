from app.schemas.remediation import RemediationActionType
from app.services.remediation_executor import execute_remediation_plan


def test_safety_blocked_namespaces():
    for ns in ("kube-system", "monitoring", "kube-public"):
        plan = {
            "action_type": RemediationActionType.RESTART_WORKLOAD,
            "target_namespace": ns,
            "target_resource_type": "Deployment",
            "target_resource_name": "coredns",
            "action_payload": {},
        }
        res = execute_remediation_plan(plan, dry_run=False)
        assert res["success"] is False
        assert res["error"] == "ProtectedNamespaceViolation"


def test_safety_blocked_resource_types():
    for rtype in ("PersistentVolumeClaim", "PersistentVolume", "Namespace", "Secret", "ConfigMap"):
        plan = {
            "action_type": RemediationActionType.RESTART_WORKLOAD,
            "target_namespace": "default",
            "target_resource_type": rtype,
            "target_resource_name": "data-pvc",
            "action_payload": {},
        }
        res = execute_remediation_plan(plan, dry_run=False)
        assert res["success"] is False
        assert res["error"] == "ResourceTypeNotAllowed"


def test_safety_blocked_database_pod_deletion():
    for db_name in ("demostore-postgres-6fb7b47fdf", "redis-cluster-0", "mysql-primary"):
        plan = {
            "action_type": RemediationActionType.RESTART_WORKLOAD,
            "target_namespace": "default",
            "target_resource_type": "Pod",
            "target_resource_name": db_name,
            "action_payload": {},
        }
        res = execute_remediation_plan(plan, dry_run=False)
        assert res["success"] is False
        assert res["error"] == "StatefulWorkloadProtected"


def test_safety_blocked_excessive_scaling():
    plan = {
        "action_type": RemediationActionType.SCALE_REPLICAS,
        "target_namespace": "default",
        "target_resource_type": "Deployment",
        "target_resource_name": "demostore-api",
        "action_payload": {"target_replicas": 10},
    }
    res = execute_remediation_plan(plan, dry_run=False)
    assert res["success"] is False
    assert res["error"] == "ReplicaBoundsExceeded"


def test_safety_blocked_unknown_action():
    plan = {
        "action_type": "DROP_DATABASE_TABLE",
        "target_namespace": "default",
        "target_resource_type": "Deployment",
        "target_resource_name": "app",
        "action_payload": {},
    }
    res = execute_remediation_plan(plan, dry_run=False)
    assert res["success"] is False
    assert res["error"] == "ActionNotAllowed"
