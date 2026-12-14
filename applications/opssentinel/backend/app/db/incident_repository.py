import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.db.database import get_db_connection


def _parse_row(row: Any) -> dict[str, Any]:
    if row is None:
        return {}
    data = dict(row)
    if isinstance(data.get("evidence"), str):
        try:
            data["evidence"] = json.loads(data["evidence"])
        except json.JSONDecodeError:
            data["evidence"] = {}
    return data


def find_active_by_fingerprint(fingerprint: str, custom_path: str | None = None) -> dict[str, Any] | None:
    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT * FROM incidents
            WHERE fingerprint = ? AND status IN ('open', 'acknowledged')
            ORDER BY last_seen_at DESC
            LIMIT 1
            """,
            (fingerprint,),
        )
        row = cursor.fetchone()
        return _parse_row(row) if row else None


def create_incident(
    fingerprint: str,
    title: str,
    description: str,
    severity: str,
    resource_type: str,
    resource_name: str,
    rule_type: str,
    evidence: dict[str, Any],
    namespace: str | None = None,
    custom_path: str | None = None,
) -> dict[str, Any]:
    incident_id = f"inc-{uuid.uuid4().hex[:12]}"
    now_iso = datetime.now(timezone.utc).isoformat()
    evidence_json = json.dumps(evidence or {})

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO incidents (
                id, fingerprint, title, description, severity, status,
                namespace, resource_type, resource_name, rule_type,
                evidence, first_seen_at, last_seen_at, occurrence_count
            ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            (
                incident_id,
                fingerprint,
                title,
                description,
                severity,
                namespace,
                resource_type,
                resource_name,
                rule_type,
                evidence_json,
                now_iso,
                now_iso,
            ),
        )
        cursor.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,))
        row = cursor.fetchone()
        return _parse_row(row)


def update_active_incident(
    incident_id: str,
    evidence: dict[str, Any],
    custom_path: str | None = None,
) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    evidence_json = json.dumps(evidence or {})

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE incidents
            SET last_seen_at = ?, evidence = ?, occurrence_count = occurrence_count + 1
            WHERE id = ?
            """,
            (now_iso, evidence_json, incident_id),
        )
        cursor.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,))
        row = cursor.fetchone()
        return _parse_row(row)


def get_incident(incident_id: str, custom_path: str | None = None) -> dict[str, Any] | None:
    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,))
        row = cursor.fetchone()
        return _parse_row(row) if row else None


def list_incidents(
    status: str | None = None,
    severity: str | None = None,
    namespace: str | None = None,
    resource_type: str | None = None,
    limit: int = 100,
    offset: int = 0,
    custom_path: str | None = None,
) -> tuple[int, list[dict[str, Any]]]:
    conditions: list[str] = []
    params: list[Any] = []

    if status:
        conditions.append("status = ?")
        params.append(status)
    if severity:
        conditions.append("severity = ?")
        params.append(severity)
    if namespace:
        conditions.append("namespace = ?")
        params.append(namespace)
    if resource_type:
        conditions.append("resource_type = ?")
        params.append(resource_type)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        # Count total
        count_query = f"SELECT COUNT(*) FROM incidents {where_clause}"
        cursor.execute(count_query, params)
        total = cursor.fetchone()[0]

        # Select page
        select_query = f"""
            SELECT * FROM incidents {where_clause}
            ORDER BY last_seen_at DESC
            LIMIT ? OFFSET ?
        """
        cursor.execute(select_query, params + [limit, offset])
        rows = cursor.fetchall()
        items = [_parse_row(r) for r in rows]
        return total, items


def update_incident_status(
    incident_id: str,
    new_status: str,
    custom_path: str | None = None,
) -> dict[str, Any] | None:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,))
        existing = cursor.fetchone()
        if not existing:
            return None

        if new_status == "acknowledged":
            cursor.execute(
                """
                UPDATE incidents
                SET status = 'acknowledged', acknowledged_at = ?
                WHERE id = ?
                """,
                (now_iso, incident_id),
            )
        elif new_status == "resolved":
            cursor.execute(
                """
                UPDATE incidents
                SET status = 'resolved', resolved_at = ?
                WHERE id = ?
                """,
                (now_iso, incident_id),
            )
        else:
            cursor.execute(
                "UPDATE incidents SET status = ? WHERE id = ?",
                (new_status, incident_id),
            )

        cursor.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,))
        return _parse_row(cursor.fetchone())
