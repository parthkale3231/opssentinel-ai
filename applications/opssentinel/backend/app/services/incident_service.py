from datetime import datetime, timezone
from typing import Any

from app.db import incident_repository
from app.db.database import init_db
from app.services import kubernetes
from app.services.incident_detector import (
    detect_node_incidents,
    detect_pod_incidents,
    detect_warning_event_incidents,
)


def ensure_db_initialized(custom_path: str | None = None) -> None:
    init_db(custom_path)


def run_incident_scan(custom_db_path: str | None = None) -> dict[str, Any]:
    ensure_db_initialized(custom_db_path)

    # 1. Gather live Kubernetes telemetry (read-only)
    nodes = kubernetes.list_nodes()
    pods = kubernetes.list_pods()
    events = kubernetes.list_warning_events()

    # 2. Run detection rules
    candidates: list[dict[str, Any]] = []
    candidates.extend(detect_node_incidents(nodes))
    candidates.extend(detect_pod_incidents(pods))
    candidates.extend(detect_warning_event_incidents(events))

    new_count = 0
    updated_count = 0
    saved_items: list[dict[str, Any]] = []

    # 3. Deduplicate and persist
    for c in candidates:
        fp = c["fingerprint"]
        existing = incident_repository.find_active_by_fingerprint(fp, custom_path=custom_db_path)
        if existing:
            # Already active: update last seen and merge evidence
            merged_evidence = dict(existing.get("evidence", {}))
            merged_evidence.update(c.get("evidence", {}))
            updated = incident_repository.update_active_incident(
                existing["id"],
                merged_evidence,
                custom_path=custom_db_path,
            )
            saved_items.append(updated)
            updated_count += 1
        else:
            created = incident_repository.create_incident(
                fingerprint=fp,
                title=c["title"],
                description=c["description"],
                severity=c["severity"],
                resource_type=c["resource_type"],
                resource_name=c["resource_name"],
                rule_type=c["rule_type"],
                evidence=c["evidence"],
                namespace=c.get("namespace"),
                custom_path=custom_db_path,
            )
            saved_items.append(created)
            new_count += 1

    return {
        "scanned_at": datetime.now(timezone.utc),
        "detected_count": len(candidates),
        "new_incidents": new_count,
        "updated_incidents": updated_count,
        "items": saved_items,
    }


def get_incident(incident_id: str, custom_db_path: str | None = None) -> dict[str, Any] | None:
    ensure_db_initialized(custom_db_path)
    return incident_repository.get_incident(incident_id, custom_path=custom_db_path)


def list_incidents(
    status: str | None = None,
    severity: str | None = None,
    namespace: str | None = None,
    resource_type: str | None = None,
    limit: int = 100,
    offset: int = 0,
    custom_db_path: str | None = None,
) -> tuple[int, list[dict[str, Any]]]:
    ensure_db_initialized(custom_db_path)
    return incident_repository.list_incidents(
        status=status,
        severity=severity,
        namespace=namespace,
        resource_type=resource_type,
        limit=limit,
        offset=offset,
        custom_path=custom_db_path,
    )


def acknowledge_incident(incident_id: str, custom_db_path: str | None = None) -> dict[str, Any] | None:
    ensure_db_initialized(custom_db_path)
    return incident_repository.update_incident_status(
        incident_id, "acknowledged", custom_path=custom_db_path
    )


def resolve_incident(incident_id: str, custom_db_path: str | None = None) -> dict[str, Any] | None:
    ensure_db_initialized(custom_db_path)
    return incident_repository.update_incident_status(
        incident_id, "resolved", custom_path=custom_db_path
    )
