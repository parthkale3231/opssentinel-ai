from pathlib import Path
from unittest.mock import MagicMock, patch
import pytest
import yaml
from kubernetes.client.exceptions import ApiException

from app.core.config import settings
from app.services.kubernetes import get_remediation_clients, clear_kubernetes_client_caches
from app.services.remediation_executor import execute_remediation_plan
from app.services.verification_service import verify_workload_recovery
from app.schemas.remediation import RemediationActionType


# Locate the root of the project to find kubernetes manifests
REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent.parent
LAB_RBAC_PATH = REPO_ROOT / "kubernetes" / "lab" / "remediation-controller-rbac.yaml"
BASE_RBAC_DIR = REPO_ROOT / "kubernetes" / "base" / "rbac"

PROHIBITED_RESOURCES = {
    "namespaces",
    "persistentvolumes",
    "persistentvolumeclaims",
    "secrets",
    "configmaps",
    "nodes",
    "serviceaccounts",
    "clusterroles",
    "clusterrolebindings",
    "ingress",
    "ingresses",
    "networkpolicies",
}

PROHIBITED_VERBS = {
    "*",
    "deletecollection",
    "create",
}


def test_lab_rbac_manifest_exists_and_parses():
    assert LAB_RBAC_PATH.is_file(), f"Manifest file not found: {LAB_RBAC_PATH}"
    with open(LAB_RBAC_PATH, "r", encoding="utf-8") as f:
        docs = list(yaml.safe_load_all(f))
    assert len(docs) == 3, f"Expected 3 documents in lab RBAC manifest, got {len(docs)}"

    kinds = [doc.get("kind") for doc in docs]
    assert "ServiceAccount" in kinds
    assert "Role" in kinds
    assert "RoleBinding" in kinds


def test_lab_serviceaccount_specification():
    with open(LAB_RBAC_PATH, "r", encoding="utf-8") as f:
        docs = list(yaml.safe_load_all(f))

    sa = next(d for d in docs if d.get("kind") == "ServiceAccount")
    assert sa["metadata"]["name"] == "remediation-controller"
    assert sa["metadata"]["namespace"] == "opssentinel-lab"


def test_lab_role_is_namespace_scoped_and_least_privilege():
    with open(LAB_RBAC_PATH, "r", encoding="utf-8") as f:
        docs = list(yaml.safe_load_all(f))

    role = next(d for d in docs if d.get("kind") == "Role")
    # Must be Role, NOT ClusterRole
    assert role["kind"] == "Role"
    assert role["metadata"]["name"] == "remediation-controller-role"
    assert role["metadata"]["namespace"] == "opssentinel-lab"

    rules = role.get("rules", [])
    assert len(rules) > 0

    all_resources = set()
    all_verbs = set()

    for rule in rules:
        api_groups = rule.get("apiGroups", [])
        resources = rule.get("resources", [])
        verbs = rule.get("verbs", [])

        # Check for wildcards
        assert "*" not in api_groups, "Wildcards in apiGroups are strictly forbidden"
        assert "*" not in resources, "Wildcards in resources are strictly forbidden"
        assert "*" not in verbs, "Wildcards in verbs are strictly forbidden"

        for r in resources:
            all_resources.add(r.lower())
            assert r.lower() not in PROHIBITED_RESOURCES, f"Prohibited resource '{r}' found in RBAC Role"

        for v in verbs:
            all_verbs.add(v.lower())
            assert v.lower() not in PROHIBITED_VERBS, f"Prohibited verb '{v}' found in RBAC Role"

    # Verify explicitly allowed resources are present
    assert "deployments" in all_resources
    assert "deployments/scale" in all_resources
    assert "pods" in all_resources

    # Verify no unexpected extra resources
    allowed_exact = {"deployments", "deployments/scale", "pods"}
    assert all_resources == allowed_exact, f"Extra unexpected resources in Role: {all_resources - allowed_exact}"


def test_lab_rolebinding_specification():
    with open(LAB_RBAC_PATH, "r", encoding="utf-8") as f:
        docs = list(yaml.safe_load_all(f))

    binding = next(d for d in docs if d.get("kind") == "RoleBinding")
    assert binding["kind"] == "RoleBinding"
    assert binding["metadata"]["name"] == "remediation-controller-binding"
    assert binding["metadata"]["namespace"] == "opssentinel-lab"
    assert binding["roleRef"]["name"] == "remediation-controller-role"
    assert binding["roleRef"]["kind"] == "Role"

    subjects = binding.get("subjects", [])
    assert len(subjects) == 1
    assert subjects[0]["name"] == "remediation-controller"
    assert subjects[0]["namespace"] == "opssentinel-lab"


def test_base_rbac_manifests():
    sa_path = BASE_RBAC_DIR / "serviceaccount.yaml"
    role_path = BASE_RBAC_DIR / "role.yaml"
    rb_path = BASE_RBAC_DIR / "rolebinding.yaml"
    kust_path = BASE_RBAC_DIR / "kustomization.yaml"

    for p in [sa_path, role_path, rb_path, kust_path]:
        assert p.is_file(), f"Missing base RBAC file: {p}"

    with open(role_path, "r", encoding="utf-8") as f:
        role = yaml.safe_load(f)
    assert role["kind"] == "Role"
    for rule in role.get("rules", []):
        for r in rule.get("resources", []):
            assert r.lower() not in PROHIBITED_RESOURCES
        for v in rule.get("verbs", []):
            assert v.lower() not in PROHIBITED_VERBS


def test_remediation_client_identity_and_caching():
    clear_kubernetes_client_caches()
    clients = get_remediation_clients()
    assert "core" in clients
    assert "apps" in clients
    assert clients["service_account"] == "remediation-controller"


def test_remediation_executor_uses_remediation_client():
    mock_apps = MagicMock()
    mock_core = MagicMock()
    mock_clients = {
        "apps": mock_apps,
        "core": mock_core,
        "service_account": "remediation-controller",
    }

    plan = {
        "id": "rem-rbac-test-1",
        "action_type": RemediationActionType.RESTART_WORKLOAD,
        "target_namespace": "opssentinel-lab",
        "target_resource_type": "Deployment",
        "target_resource_name": "simulation-workload",
        "action_payload": {},
    }

    result = execute_remediation_plan(plan, dry_run=False, k8s_clients=mock_clients)
    assert result["success"] is True
    assert mock_apps.patch_namespaced_deployment.called
    call_args = mock_apps.patch_namespaced_deployment.call_args[1]
    assert call_args["name"] == "simulation-workload"
    assert call_args["namespace"] == "opssentinel-lab"


def test_remediation_executor_enforces_rbac_403_forbidden_cleanly():
    """
    Simulates a Kubernetes 403 Forbidden ApiException when an unauthorized
    action or resource mutation is rejected by the API server RBAC authorizer.
    """
    mock_apps = MagicMock()
    mock_apps.patch_namespaced_deployment.side_effect = ApiException(
        status=403,
        reason="Forbidden: User 'system:serviceaccount:opssentinel-lab:remediation-controller' cannot patch resource 'deployments' in API group 'apps' in the namespace 'kube-system'",
    )
    mock_clients = {
        "apps": mock_apps,
        "core": MagicMock(),
        "service_account": "remediation-controller",
    }

    plan = {
        "id": "rem-rbac-test-forbidden",
        "action_type": RemediationActionType.RESTART_WORKLOAD,
        "target_namespace": "opssentinel-lab",
        "target_resource_type": "Deployment",
        "target_resource_name": "unauthorized-deployment",
        "action_payload": {},
    }

    result = execute_remediation_plan(plan, dry_run=False, k8s_clients=mock_clients)
    assert result["success"] is False
    assert result["status_code"] == 403
    assert "403" in result["output"]
    assert "Forbidden" in result["output"]


def test_verification_service_handles_rbac_403_forbidden_cleanly():
    mock_apps = MagicMock()
    mock_apps.read_namespaced_deployment.side_effect = ApiException(
        status=403,
        reason="Forbidden: User cannot read deployments in namespace 'opssentinel-lab'",
    )
    mock_clients = {
        "apps": mock_apps,
        "core": MagicMock(),
        "service_account": "remediation-controller",
    }

    result = verify_workload_recovery(
        namespace="opssentinel-lab",
        resource_type="Deployment",
        resource_name="simulation-workload",
        max_wait_seconds=1,
        poll_interval=0.1,
        k8s_clients=mock_clients,
    )
    assert result["verified"] is False
    assert "Forbidden" in result["message"]
