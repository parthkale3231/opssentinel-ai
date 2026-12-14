import hashlib
from datetime import datetime, timezone
from typing import Any

from app.core.config import settings


def compute_fingerprint(
    rule_type: str,
    namespace: str | None,
    resource_type: str,
    resource_name: str,
    sub_key: str = "",
) -> str:
    raw = f"{rule_type}:{namespace or 'cluster'}:{resource_type}:{resource_name}:{sub_key}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def detect_node_incidents(nodes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    incidents = []
    for node in nodes:
        node_name = node.get("name", "unknown")
        if not node.get("ready", True):
            fp = compute_fingerprint("node_not_ready", None, "node", node_name)
            incidents.append({
                "fingerprint": fp,
                "rule_type": "node_not_ready",
                "title": f"Node {node_name} is NotReady",
                "description": f"Cluster node '{node_name}' is currently in NotReady condition.",
                "severity": "critical",
                "namespace": None,
                "resource_type": "node",
                "resource_name": node_name,
                "evidence": {
                    "node": node_name,
                    "roles": node.get("roles", []),
                    "capacity": node.get("capacity", {}),
                    "allocatable": node.get("allocatable", {}),
                    "created_at": node.get("created_at"),
                },
            })
    return incidents


def detect_pod_incidents(
    pods: list[dict[str, Any]],
    pending_threshold_seconds: int | None = None,
    restart_threshold: int | None = None,
) -> list[dict[str, Any]]:
    p_thresh = (
        pending_threshold_seconds
        if pending_threshold_seconds is not None
        else settings.incident_pending_threshold_seconds
    )
    r_thresh = (
        restart_threshold
        if restart_threshold is not None
        else settings.incident_restart_threshold
    )

    incidents = []
    now = datetime.now(timezone.utc)

    for pod in pods:
        name = pod.get("name", "unknown")
        ns = pod.get("namespace", "default")
        phase = pod.get("phase", "Unknown")
        node_name = pod.get("node")
        created_at_str = pod.get("created_at")
        containers = pod.get("containers", [])

        # 1. Pod Failed
        if phase == "Failed":
            fp = compute_fingerprint("pod_failed", ns, "pod", name)
            incidents.append({
                "fingerprint": fp,
                "rule_type": "pod_failed",
                "title": f"Pod {name} has Failed",
                "description": f"Pod '{name}' in namespace '{ns}' has transitioned to Failed state.",
                "severity": "critical",
                "namespace": ns,
                "resource_type": "pod",
                "resource_name": name,
                "evidence": {
                    "pod": name,
                    "namespace": ns,
                    "phase": phase,
                    "node": node_name,
                    "containers": containers,
                },
            })
            continue

        # 2. Pod stuck in Pending
        if phase == "Pending" and created_at_str:
            try:
                created_dt = datetime.fromisoformat(created_at_str)
                if created_dt.tzinfo is None:
                    created_dt = created_dt.replace(tzinfo=timezone.utc)
                age_seconds = (now - created_dt).total_seconds()
            except (ValueError, TypeError):
                age_seconds = 0

            if age_seconds >= p_thresh:
                age_minutes = round(age_seconds / 60, 1)
                fp = compute_fingerprint("pod_pending_timeout", ns, "pod", name)
                incidents.append({
                    "fingerprint": fp,
                    "rule_type": "pod_pending_timeout",
                    "title": f"Pod {name} stuck in Pending",
                    "description": f"Pod '{name}' in namespace '{ns}' has been stuck in Pending for {age_minutes} minutes (threshold: {round(p_thresh / 60, 1)}m).",
                    "severity": "high",
                    "namespace": ns,
                    "resource_type": "pod",
                    "resource_name": name,
                    "evidence": {
                        "pod": name,
                        "namespace": ns,
                        "phase": phase,
                        "node": node_name,
                        "age_seconds": age_seconds,
                        "containers": containers,
                    },
                })

        # 3. Container specific rules: CrashLoopBackOff, ImagePullBackOff, CreateContainerConfigError
        has_crashloop = False
        for c in containers:
            c_name = c.get("name", "unknown")
            state = c.get("state")
            reason = c.get("reason")
            restarts = c.get("restarts", 0)
            message = c.get("message")
            exit_code = c.get("exit_code")

            # CrashLoopBackOff / CreateContainerConfigError
            if reason in ("CrashLoopBackOff", "CreateContainerConfigError"):
                has_crashloop = True
                severity = "critical" if reason == "CrashLoopBackOff" else "high"
                fp = compute_fingerprint(f"container_{reason.lower()}", ns, "pod", name, c_name)
                incidents.append({
                    "fingerprint": fp,
                    "rule_type": f"container_{reason.lower()}",
                    "title": f"Container {c_name} in {name} is in {reason}",
                    "description": f"Container '{c_name}' in pod '{name}' ({ns}) is failing with {reason}. Restarts: {restarts}.",
                    "severity": severity,
                    "namespace": ns,
                    "resource_type": "pod",
                    "resource_name": name,
                    "evidence": {
                        "pod": name,
                        "namespace": ns,
                        "container": c_name,
                        "state": state,
                        "reason": reason,
                        "restarts": restarts,
                        "message": message,
                        "exit_code": exit_code,
                        "node": node_name,
                    },
                })

            # ImagePullBackOff / ErrImagePull
            elif reason in ("ImagePullBackOff", "ErrImagePull"):
                fp = compute_fingerprint("container_image_pull_backoff", ns, "pod", name, c_name)
                incidents.append({
                    "fingerprint": fp,
                    "rule_type": "container_image_pull_backoff",
                    "title": f"Container {c_name} in {name} cannot pull image",
                    "description": f"Container '{c_name}' in pod '{name}' ({ns}) encountered {reason}: {message or 'Image pull failure'}.",
                    "severity": "high",
                    "namespace": ns,
                    "resource_type": "pod",
                    "resource_name": name,
                    "evidence": {
                        "pod": name,
                        "namespace": ns,
                        "container": c_name,
                        "state": state,
                        "reason": reason,
                        "restarts": restarts,
                        "message": message,
                        "node": node_name,
                    },
                })

            # 4. High restarts (without explicit CrashLoopBackOff at the exact second)
            elif restarts >= r_thresh and not has_crashloop:
                severity = "high" if restarts >= 20 else "medium"
                fp = compute_fingerprint("container_high_restarts", ns, "pod", name, c_name)
                incidents.append({
                    "fingerprint": fp,
                    "rule_type": "container_high_restarts",
                    "title": f"Elevated restart count on {c_name} in {name}",
                    "description": f"Container '{c_name}' in pod '{name}' ({ns}) has restarted {restarts} times (threshold: {r_thresh}).",
                    "severity": severity,
                    "namespace": ns,
                    "resource_type": "pod",
                    "resource_name": name,
                    "evidence": {
                        "pod": name,
                        "namespace": ns,
                        "container": c_name,
                        "restarts": restarts,
                        "state": state,
                        "reason": reason,
                        "node": node_name,
                    },
                })

    return incidents


def detect_warning_event_incidents(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    incidents = []
    # Avoid generating dozens of duplicate events for same involved object
    seen_keys: set[str] = set()

    for e in events:
        reason = e.get("reason", "Unknown")
        ns = e.get("namespace")
        involved = e.get("involved_object", {})
        kind = (involved.get("kind") or "Object").lower()
        res_name = involved.get("name") or "unknown"
        count = e.get("count", 1)
        message = e.get("message", "")

        event_key = f"{kind}:{res_name}:{ns}:{reason}"
        if event_key in seen_keys:
            continue
        seen_keys.add(event_key)

        # High severity for critical failures; medium for scheduling/warnings
        if reason in ("BackOff", "FailedScheduling", "FailedMount", "OOMKilled", "Unhealthy"):
            severity = "high"
        else:
            severity = "medium"

        fp = compute_fingerprint(f"event_{reason.lower()}", ns, kind, res_name)
        incidents.append({
            "fingerprint": fp,
            "rule_type": f"event_{reason.lower()}",
            "title": f"Warning: {reason} on {kind}/{res_name}",
            "description": f"Kubernetes Warning event on {kind} '{res_name}' in {ns or 'cluster'}: {message} (count: {count}).",
            "severity": severity,
            "namespace": ns,
            "resource_type": kind,
            "resource_name": res_name,
            "evidence": {
                "reason": reason,
                "message": message,
                "count": count,
                "involved_object": involved,
                "first_timestamp": e.get("first_timestamp"),
                "last_timestamp": e.get("last_timestamp"),
            },
        })

    return incidents
