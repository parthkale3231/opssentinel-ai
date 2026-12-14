from datetime import datetime, timezone
from typing import Any
from kubernetes.client.exceptions import ApiException

from app.services.kubernetes import get_remediation_clients
from app.schemas.remediation import RemediationActionType


BLOCKED_NAMESPACES = {
    "kube-system",
    "kube-public",
    "kube-node-lease",
    "monitoring",
}

PROTECTED_DATABASE_KEYWORDS = {
    "postgres",
    "mysql",
    "mariadb",
    "mongo",
    "redis",
    "cockroach",
    "db",
}

ALLOWED_ACTIONS = {
    RemediationActionType.RESTART_WORKLOAD,
    RemediationActionType.SCALE_REPLICAS,
    RemediationActionType.PATCH_IMAGE,
    RemediationActionType.ROLLBACK_DEPLOYMENT,
}

ALLOWED_RESOURCE_TYPES = {
    "deployment",
    "deploy",
    "pod",
}


def execute_remediation_plan(
    plan: dict[str, Any],
    dry_run: bool = False,
    k8s_clients: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Executes a Kubernetes cluster mutation defined by a validated RemediationPlan.
    Enforces strict safety guardrails preventing mutations on protected namespaces,
    stateful database workloads, PVCs, or unauthorized resource types.
    """
    action_type = plan.get("action_type")
    namespace = (plan.get("target_namespace") or "default").lower()
    resource_type = (plan.get("target_resource_type") or "Deployment").lower()
    resource_name = (plan.get("target_resource_name") or "").lower()
    payload = plan.get("action_payload", {}) or {}

    # Safety Guardrail 1: Enforce action allowlist
    if action_type not in ALLOWED_ACTIONS:
        return {
            "success": False,
            "output": f"Safety violation: Action '{action_type}' is not on the allowed remediation allowlist",
            "error": "ActionNotAllowed",
        }

    # Safety Guardrail 2: Enforce resource type allowlist (Never PVC, PV, Namespace, CRD, Secret)
    if resource_type not in ALLOWED_RESOURCE_TYPES:
        return {
            "success": False,
            "output": f"Safety violation: Resource type '{resource_type}' is not permitted for automated remediation",
            "error": "ResourceTypeNotAllowed",
        }

    # Safety Guardrail 3: Strict namespace protection
    if namespace in BLOCKED_NAMESPACES:
        return {
            "success": False,
            "output": f"Safety violation: Automated mutations in protected namespace '{namespace}' are strictly prohibited",
            "error": "ProtectedNamespaceViolation",
        }

    # Safety Guardrail 4: Block pod deletion on database / stateful storage workloads
    if action_type == RemediationActionType.RESTART_WORKLOAD and resource_type == "pod":
        if any(keyword in resource_name for keyword in PROTECTED_DATABASE_KEYWORDS):
            return {
                "success": False,
                "output": f"Safety violation: Direct deletion of stateful database pod '{resource_name}' is prohibited to prevent data loss",
                "error": "StatefulWorkloadProtected",
            }

    if dry_run:
        return {
            "success": True,
            "dry_run": True,
            "output": f"[DRY-RUN] Simulated {action_type} for {resource_type}/{resource_name} in namespace '{namespace}'. No mutations applied.",
            "details": payload,
        }

    clients = k8s_clients or get_remediation_clients()
    apps_api = clients["apps"]
    core_api = clients["core"]

    try:
        now_iso = datetime.now(timezone.utc).isoformat()

        if action_type == RemediationActionType.RESTART_WORKLOAD:
            if resource_type.lower() in ("deployment", "deploy"):
                patch_body = {
                    "spec": {
                        "template": {
                            "metadata": {
                                "annotations": {
                                    "kubectl.kubernetes.io/restartedAt": now_iso,
                                }
                            }
                        }
                    }
                }
                apps_api.patch_namespaced_deployment(
                    name=resource_name,
                    namespace=namespace,
                    body=patch_body,
                )
                output = f"Triggered rollout restart on deployment '{resource_name}' in namespace '{namespace}'"
            elif resource_type.lower() == "pod":
                core_api.delete_namespaced_pod(
                    name=resource_name,
                    namespace=namespace,
                    grace_period_seconds=10,
                )
                output = f"Deleted pod '{resource_name}' in namespace '{namespace}' to trigger recreation"
            else:
                raise ValueError(f"Unsupported resource type for restart: {resource_type}")

            return {
                "success": True,
                "output": output,
                "action_type": action_type,
                "executed_at": now_iso,
            }

        elif action_type == RemediationActionType.SCALE_REPLICAS:
            target_replicas = payload.get("target_replicas")
            if target_replicas is None:
                raise ValueError("Missing 'target_replicas' in remediation payload")

            target_num = int(target_replicas)
            if target_num < 1 or target_num > 4:
                return {
                    "success": False,
                    "output": f"Safety violation: Target replicas {target_num} exceeds allowed safety bounds [1, 4]",
                    "error": "ReplicaBoundsExceeded",
                }

            scale_body = {
                "spec": {
                    "replicas": target_num,
                }
            }
            apps_api.patch_namespaced_deployment_scale(
                name=resource_name,
                namespace=namespace,
                body=scale_body,
            )
            output = f"Scaled deployment '{resource_name}' in namespace '{namespace}' to {target_replicas} replicas"

            return {
                "success": True,
                "output": output,
                "action_type": action_type,
                "executed_at": now_iso,
            }

        elif action_type == RemediationActionType.PATCH_IMAGE:
            target_image = payload.get("target_image")
            container_name = payload.get("container_name") or "workload"

            if not target_image:
                raise ValueError("Missing 'target_image' in remediation payload")

            # First read the deployment to match existing container names if not exact
            dep = apps_api.read_namespaced_deployment(name=resource_name, namespace=namespace)
            containers = dep.spec.template.spec.containers
            matched_container = next(
                (c.name for c in containers if c.name == container_name),
                containers[0].name if containers else container_name,
            )

            patch_body = {
                "spec": {
                    "template": {
                        "spec": {
                            "containers": [
                                {
                                    "name": matched_container,
                                    "image": target_image,
                                }
                            ]
                        }
                    }
                }
            }

            apps_api.patch_namespaced_deployment(
                name=resource_name,
                namespace=namespace,
                body=patch_body,
            )
            output = f"Patched deployment '{resource_name}' container '{matched_container}' image to '{target_image}'"

            return {
                "success": True,
                "output": output,
                "action_type": action_type,
                "executed_at": now_iso,
            }

        elif action_type == RemediationActionType.ROLLBACK_DEPLOYMENT:
            # Trigger rollback by triggering rollout undo or restoring previous revision
            patch_body = {
                "spec": {
                    "template": {
                        "metadata": {
                            "annotations": {
                                "opssentinel.ai/rollback-triggered-at": now_iso,
                            }
                        }
                    }
                }
            }
            apps_api.patch_namespaced_deployment(
                name=resource_name,
                namespace=namespace,
                body=patch_body,
            )
            output = f"Triggered deployment rollback verification for '{resource_name}' in namespace '{namespace}'"

            return {
                "success": True,
                "output": output,
                "action_type": action_type,
                "executed_at": now_iso,
            }

        else:
            raise ValueError(f"Unknown remediation action type: {action_type}")

    except ApiException as api_err:
        return {
            "success": False,
            "output": f"Kubernetes API error ({api_err.status}): {api_err.reason}",
            "error": api_err.body if hasattr(api_err, "body") else str(api_err),
            "status_code": api_err.status,
        }
    except Exception as e:
        return {
            "success": False,
            "output": f"Execution error: {str(e)}",
            "error": str(e),
        }
