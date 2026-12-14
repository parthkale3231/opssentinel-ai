import os
from functools import lru_cache

from kubernetes import client, config
from kubernetes.config.config_exception import ConfigException

from app.core.config import settings


@lru_cache(maxsize=1)
def get_clients():
    try:
        config.load_incluster_config()
    except ConfigException:
        config.load_kube_config(
            context=os.getenv(
                "KUBERNETES_CONTEXT", "kind-kind-kubemind"
            )
        )

    return {
        "core": client.CoreV1Api(),
        "apps": client.AppsV1Api(),
        "version": client.VersionApi(),
    }


@lru_cache(maxsize=1)
def get_remediation_clients():
    """
    Returns dedicated Kubernetes API clients configured specifically for the
    remediation controller identity ('remediation-controller').

    Supports:
    1. Dedicated kubeconfig file via REMEDIATION_KUBECONFIG_PATH.
    2. Dedicated kubecontext via REMEDIATION_KUBE_CONTEXT.
    3. Dedicated ServiceAccount token via REMEDIATION_TOKEN or REMEDIATION_TOKEN_PATH.
    4. Fallback: Uses default cluster clients with remediation identity metadata,
       ensuring non-breaking local testing and staging environments.
    """
    sa_name = getattr(settings, "remediation_service_account", "remediation-controller")

    # Path 1: Custom kubeconfig file
    kubeconfig_path = getattr(settings, "remediation_kubeconfig_path", None)
    if kubeconfig_path and os.path.isfile(kubeconfig_path):
        configuration = client.Configuration()
        config.load_kube_config(
            config_file=kubeconfig_path,
            context=getattr(settings, "remediation_kube_context", None),
            client_configuration=configuration,
        )
        api_client = client.ApiClient(configuration)
        return {
            "core": client.CoreV1Api(api_client),
            "apps": client.AppsV1Api(api_client),
            "version": client.VersionApi(api_client),
            "service_account": sa_name,
            "is_dedicated": True,
        }

    # Path 2: Dedicated context in current kubeconfig
    remediation_ctx = getattr(settings, "remediation_kube_context", None)
    if remediation_ctx:
        configuration = client.Configuration()
        config.load_kube_config(
            context=remediation_ctx,
            client_configuration=configuration,
        )
        api_client = client.ApiClient(configuration)
        return {
            "core": client.CoreV1Api(api_client),
            "apps": client.AppsV1Api(api_client),
            "version": client.VersionApi(api_client),
            "service_account": sa_name,
            "is_dedicated": True,
        }

    # Path 3: Dedicated token string or file
    token = getattr(settings, "remediation_token", None)
    token_path = getattr(settings, "remediation_token_path", None)
    if not token and token_path and os.path.isfile(token_path):
        try:
            with open(token_path, "r", encoding="utf-8") as f:
                token = f.read().strip()
        except Exception:
            token = None

    if token:
        configuration = client.Configuration()
        host = os.getenv("KUBERNETES_SERVICE_HOST")
        port = os.getenv("KUBERNETES_SERVICE_PORT")
        if host and port:
            configuration.host = f"https://{host}:{port}"
        configuration.api_key = {"authorization": f"Bearer {token}"}
        api_client = client.ApiClient(configuration)
        return {
            "core": client.CoreV1Api(api_client),
            "apps": client.AppsV1Api(api_client),
            "version": client.VersionApi(api_client),
            "service_account": sa_name,
            "is_dedicated": True,
        }

    # Path 4: Fallback to existing default clients
    default = get_clients()
    return {
        "core": default["core"],
        "apps": default["apps"],
        "version": default.get("version"),
        "service_account": sa_name,
        "is_dedicated": False,
    }


def clear_kubernetes_client_caches():
    get_clients.cache_clear()
    get_remediation_clients.cache_clear()


def get_cluster_overview():
    clients = get_clients()
    nodes = clients["core"].list_node().items
    pods = clients["core"].list_pod_for_all_namespaces().items
    version = clients["version"].get_code()

    ready = sum(
        any(c.type == "Ready" and c.status == "True"
            for c in (node.status.conditions or []))
        for node in nodes
    )

    return {
        "context": os.getenv("KUBERNETES_CONTEXT", "in-cluster"),
        "version": version.git_version,
        "nodes": {
            "total": len(nodes),
            "ready": ready,
            "not_ready": len(nodes) - ready,
        },
        "pods": {
            "total": len(pods),
            "running": sum(p.status.phase == "Running" for p in pods),
            "pending": sum(p.status.phase == "Pending" for p in pods),
            "failed": sum(p.status.phase == "Failed" for p in pods),
        },
    }


def list_nodes():
    nodes = get_clients()["core"].list_node().items
    results = []

    for node in nodes:
        conditions = node.status.conditions or []
        ready = any(
            c.type == "Ready" and c.status == "True"
            for c in conditions
        )

        results.append({
            "name": node.metadata.name,
            "ready": ready,
            "roles": [
                key.split("/")[-1]
                for key in (node.metadata.labels or {})
                if key.startswith("node-role.kubernetes.io/")
            ],
            "capacity": node.status.capacity or {},
            "allocatable": node.status.allocatable or {},
            "created_at": node.metadata.creation_timestamp,
        })

    return results


def list_pods(namespace=None):
    api = get_clients()["core"]
    response = (
        api.list_namespaced_pod(namespace)
        if namespace
        else api.list_pod_for_all_namespaces()
    )

    results = []

    for pod in response.items:
        containers = pod.status.container_statuses or []
        created_at_iso = (
            pod.metadata.creation_timestamp.isoformat()
            if pod.metadata.creation_timestamp
            else None
        )
        results.append({
            "name": pod.metadata.name,
            "namespace": pod.metadata.namespace,
            "phase": pod.status.phase,
            "node": pod.spec.node_name,
            "created_at": created_at_iso,
            "restarts": sum(c.restart_count for c in containers),
            "containers": [{
                "name": c.name,
                "ready": c.ready,
                "restarts": c.restart_count,
                "state": (
                    "waiting" if c.state.waiting
                    else "terminated" if c.state.terminated
                    else "running" if c.state.running
                    else "unknown"
                ),
                "reason": (
                    c.state.waiting.reason if c.state.waiting
                    else c.state.terminated.reason if c.state.terminated
                    else None
                ),
                "message": (
                    c.state.waiting.message if c.state.waiting
                    else c.state.terminated.message if c.state.terminated
                    else None
                ),
                "exit_code": (
                    c.state.terminated.exit_code if c.state.terminated
                    else None
                ),
            } for c in containers],
        })

    return results


def list_warning_events(namespace=None):
    api = get_clients()["core"]
    response = (
        api.list_namespaced_event(namespace)
        if namespace
        else api.list_event_for_all_namespaces()
    )

    results = []
    for e in response.items:
        if e.type == "Warning":
            results.append({
                "reason": e.reason,
                "message": e.message,
                "type": e.type,
                "count": e.count or 1,
                "namespace": e.metadata.namespace,
                "involved_object": {
                    "kind": getattr(e.involved_object, "kind", None),
                    "name": getattr(e.involved_object, "name", None),
                    "namespace": getattr(e.involved_object, "namespace", None),
                },
                "first_timestamp": (
                    e.first_timestamp.isoformat() if e.first_timestamp else None
                ),
                "last_timestamp": (
                    e.last_timestamp.isoformat() if e.last_timestamp else None
                ),
            })
    return results


def list_deployments(namespace=None):
    api = get_clients()["apps"]
    response = (
        api.list_namespaced_deployment(namespace)
        if namespace
        else api.list_deployment_for_all_namespaces()
    )

    return [{
        "name": d.metadata.name,
        "namespace": d.metadata.namespace,
        "desired_replicas": d.spec.replicas or 0,
        "ready_replicas": d.status.ready_replicas or 0,
        "available_replicas": d.status.available_replicas or 0,
        "updated_replicas": d.status.updated_replicas or 0,
        "strategy": d.spec.strategy.type,
    } for d in response.items]
