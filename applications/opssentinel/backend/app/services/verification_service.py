import time
from typing import Any
from kubernetes.client.exceptions import ApiException

from app.services.kubernetes import get_remediation_clients


def verify_workload_recovery(
    namespace: str,
    resource_type: str,
    resource_name: str,
    max_wait_seconds: int = 25,
    poll_interval: float = 2.0,
    k8s_clients: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Polls Kubernetes cluster state to verify that a remediated workload has recovered
    and reached a fully healthy, ready state with zero waiting error conditions.
    """
    clients = k8s_clients or get_remediation_clients()
    apps_api = clients["apps"]
    core_api = clients["core"]

    start_time = time.time()
    last_message = "Verification started"
    details: dict[str, Any] = {}

    while time.time() - start_time < max_wait_seconds:
        try:
            if resource_type.lower() in ("deployment", "deploy"):
                dep = apps_api.read_namespaced_deployment(name=resource_name, namespace=namespace)
                desired = dep.spec.replicas or 1
                ready = dep.status.ready_replicas or 0
                available = dep.status.available_replicas or 0
                updated = dep.status.updated_replicas if dep.status.updated_replicas is not None else ready
                observed_gen = getattr(dep.status, "observed_generation", None)
                meta_gen = getattr(dep.metadata, "generation", None)

                gen_ok = (observed_gen >= meta_gen) if (observed_gen is not None and meta_gen is not None) else True
                updated_ok = updated >= desired

                details = {
                    "desired": desired,
                    "ready": ready,
                    "available": available,
                    "updated": updated,
                    "observed_generation": observed_gen,
                    "generation": meta_gen,
                }

                # Check pods belonging to deployment
                match_labels = dep.spec.selector.match_labels or {}
                selector = ",".join([f"{k}={v}" for k, v in match_labels.items()])
                pods = core_api.list_namespaced_pod(namespace=namespace, label_selector=selector).items

                failing_reasons = []
                running_count = 0

                for pod in pods:
                    if pod.status.phase == "Running":
                        running_count += 1
                    for cs in (pod.status.container_statuses or []):
                        if cs.state and cs.state.waiting:
                            reason = cs.state.waiting.reason
                            if reason in ("ImagePullBackOff", "ErrImagePull", "CrashLoopBackOff", "CreateContainerConfigError"):
                                failing_reasons.append(f"{pod.metadata.name}: {reason}")

                if failing_reasons:
                    last_message = f"Containers still failing: {', '.join(failing_reasons)}"
                elif ready >= desired and available >= desired and running_count >= desired and gen_ok and updated_ok:
                    return {
                        "verified": True,
                        "message": f"Deployment '{resource_name}' successfully recovered: {ready}/{desired} pods Ready and Running (generation {observed_gen}).",
                        "details": details,
                        "elapsed_seconds": round(time.time() - start_time, 2),
                    }
                else:
                    last_message = f"Deployment rolling out: {ready}/{desired} ready, {updated}/{desired} updated (gen {observed_gen}/{meta_gen})."

            elif resource_type.lower() == "pod":
                pod = core_api.read_namespaced_pod(name=resource_name, namespace=namespace)
                phase = pod.status.phase
                details = {"phase": phase}

                if phase == "Running":
                    all_ready = all(
                        cs.ready for cs in (pod.status.container_statuses or [])
                    )
                    if all_ready:
                        return {
                            "verified": True,
                            "message": f"Pod '{resource_name}' is 1/1 Running and Ready.",
                            "details": details,
                            "elapsed_seconds": round(time.time() - start_time, 2),
                        }
                    else:
                        last_message = f"Pod is Running but waiting for container readiness probes."
                else:
                    last_message = f"Pod phase is '{phase}', waiting for Running."

        except ApiException as api_err:
            last_message = f"Kubernetes API check error: {api_err.reason}"
        except Exception as e:
            last_message = f"Verification check error: {str(e)}"

        time.sleep(poll_interval)

    return {
        "verified": False,
        "message": f"Verification timed out after {max_wait_seconds}s. Last state: {last_message}",
        "details": details,
        "elapsed_seconds": round(time.time() - start_time, 2),
    }
