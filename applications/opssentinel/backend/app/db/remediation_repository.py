import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from app.db.database import get_db_connection


def _parse_plan_row(row: Any) -> dict[str, Any] | None:
    if row is None:
        return None
    data = dict(row)
    if isinstance(data.get("action_payload"), str):
        try:
            data["action_payload"] = json.loads(data["action_payload"])
        except json.JSONDecodeError:
            data["action_payload"] = {}
    if isinstance(data.get("safety_checks"), str):
        try:
            data["safety_checks"] = json.loads(data["safety_checks"])
        except json.JSONDecodeError:
            data["safety_checks"] = []
    data["requires_approval"] = bool(data.get("requires_approval", 0))
    return data


def _parse_audit_row(row: Any) -> dict[str, Any] | None:
    if row is None:
        return None
    return dict(row)


def create_plan(
    incident_id: str,
    action_type: str,
    risk_level: str,
    execution_mode: str,
    target_namespace: str,
    target_resource_type: str,
    target_resource_name: str,
    action_payload: dict[str, Any] | None = None,
    safety_checks: list[str] | None = None,
    requires_approval: bool = False,
    status: str = "pending_approval",
    custom_path: str | None = None,
) -> dict[str, Any]:
    plan_id = f"rem-{uuid.uuid4().hex[:12]}"
    now_iso = datetime.now(timezone.utc).isoformat()

    payload_json = json.dumps(action_payload or {})
    safety_json = json.dumps(safety_checks or [])

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO remediation_plans (
                id, incident_id, action_type, risk_level, execution_mode,
                status, target_namespace, target_resource_type, target_resource_name,
                action_payload, safety_checks, requires_approval, verification_status,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (
                plan_id,
                incident_id,
                action_type,
                risk_level,
                execution_mode,
                status,
                target_namespace,
                target_resource_type,
                target_resource_name,
                payload_json,
                safety_json,
                1 if requires_approval else 0,
                now_iso,
            ),
        )

        # Initial audit log
        audit_id = f"audit-{uuid.uuid4().hex[:12]}"
        cursor.execute(
            """
            INSERT INTO remediation_audit_logs (
                id, plan_id, incident_id, event_type, actor, details, timestamp
            ) VALUES (?, ?, ?, 'plan_created', 'remediation_engine', ?, ?)
            """,
            (
                audit_id,
                plan_id,
                incident_id,
                f"Generated {risk_level.upper()} risk plan for {action_type} on {target_resource_type}/{target_resource_name}",
                now_iso,
            ),
        )

    return get_plan_by_id(plan_id, custom_path=custom_path)  # type: ignore


def get_plan_by_id(
    plan_id: str, custom_path: str | None = None
) -> dict[str, Any] | None:
    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM remediation_plans WHERE id = ?",
            (plan_id,),
        )
        row = cursor.fetchone()
        return _parse_plan_row(row)


def get_plans_by_incident_id(
    incident_id: str, custom_path: str | None = None
) -> list[dict[str, Any]]:
    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM remediation_plans WHERE incident_id = ? ORDER BY created_at DESC",
            (incident_id,),
        )
        rows = cursor.fetchall()
        return [_parse_plan_row(r) for r in rows if r is not None]  # type: ignore


def list_plans(
    status: str | None = None,
    incident_id: str | None = None,
    target_namespace: str | None = None,
    limit: int = 50,
    offset: int = 0,
    custom_path: str | None = None,
) -> tuple[list[dict[str, Any]], int]:
    query = "SELECT * FROM remediation_plans"
    count_query = "SELECT COUNT(*) FROM remediation_plans"
    conditions = []
    params: list[Any] = []

    if status:
        conditions.append("status = ?")
        params.append(status)
    if incident_id:
        conditions.append("incident_id = ?")
        params.append(incident_id)
    if target_namespace:
        conditions.append("target_namespace = ?")
        params.append(target_namespace)

    if conditions:
        where_clause = " WHERE " + " AND ".join(conditions)
        query += where_clause
        count_query += where_clause

    query += " ORDER BY created_at DESC LIMIT ? OFFSET ?"

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(count_query, params)
        total = cursor.fetchone()[0]

        cursor.execute(query, params + [limit, offset])
        rows = cursor.fetchall()
        items = [_parse_plan_row(r) for r in rows if r is not None]  # type: ignore

    return items, total


def update_plan_status(
    plan_id: str,
    status: str,
    execution_output: str | None = None,
    verification_status: str | None = None,
    custom_path: str | None = None,
) -> dict[str, Any] | None:
    now_iso = datetime.now(timezone.utc).isoformat()
    fields = ["status = ?"]
    params: list[Any] = [status]

    if status == "executing":
        fields.append("executed_at = ?")
        params.append(now_iso)
    elif status in ("succeeded", "failed", "aborted"):
        fields.append("completed_at = ?")
        params.append(now_iso)

    if execution_output is not None:
        fields.append("execution_output = ?")
        params.append(execution_output)

    if verification_status is not None:
        fields.append("verification_status = ?")
        params.append(verification_status)

    params.append(plan_id)

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            f"UPDATE remediation_plans SET {', '.join(fields)} WHERE id = ?",
            params,
        )

    return get_plan_by_id(plan_id, custom_path=custom_path)


def approve_plan(
    plan_id: str,
    operator_name: str = "operator",
    comment: str | None = None,
    custom_path: str | None = None,
) -> dict[str, Any] | None:
    now_iso = datetime.now(timezone.utc).isoformat()

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE remediation_plans
            SET status = 'approved', approved_by = ?, approved_at = ?
            WHERE id = ? AND status = 'pending_approval'
            """,
            (operator_name, now_iso, plan_id),
        )

        if cursor.rowcount > 0:
            plan = get_plan_by_id(plan_id, custom_path=custom_path)
            if plan:
                audit_id = f"audit-{uuid.uuid4().hex[:12]}"
                details = f"Approved by {operator_name}"
                if comment:
                    details += f": {comment}"
                cursor.execute(
                    """
                    INSERT INTO remediation_audit_logs (
                        id, plan_id, incident_id, event_type, actor, details, timestamp
                    ) VALUES (?, ?, ?, 'plan_approved', ?, ?, ?)
                    """,
                    (audit_id, plan_id, plan["incident_id"], operator_name, details, now_iso),
                )

    return get_plan_by_id(plan_id, custom_path=custom_path)


def reject_plan(
    plan_id: str,
    operator_name: str = "operator",
    reason: str = "",
    custom_path: str | None = None,
) -> dict[str, Any] | None:
    now_iso = datetime.now(timezone.utc).isoformat()

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE remediation_plans
            SET status = 'rejected', rejected_by = ?, rejected_at = ?
            WHERE id = ? AND status = 'pending_approval'
            """,
            (operator_name, now_iso, plan_id),
        )

        if cursor.rowcount > 0:
            plan = get_plan_by_id(plan_id, custom_path=custom_path)
            if plan:
                audit_id = f"audit-{uuid.uuid4().hex[:12]}"
                details = f"Rejected by {operator_name}. Reason: {reason}"
                cursor.execute(
                    """
                    INSERT INTO remediation_audit_logs (
                        id, plan_id, incident_id, event_type, actor, details, timestamp
                    ) VALUES (?, ?, ?, 'plan_rejected', ?, ?, ?)
                    """,
                    (audit_id, plan_id, plan["incident_id"], operator_name, details, now_iso),
                )

    return get_plan_by_id(plan_id, custom_path=custom_path)


def record_audit_log(
    plan_id: str,
    incident_id: str,
    event_type: str,
    actor: str,
    details: str,
    custom_path: str | None = None,
) -> dict[str, Any]:
    audit_id = f"audit-{uuid.uuid4().hex[:12]}"
    now_iso = datetime.now(timezone.utc).isoformat()

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO remediation_audit_logs (
                id, plan_id, incident_id, event_type, actor, details, timestamp
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (audit_id, plan_id, incident_id, event_type, actor, details, now_iso),
        )

    return {
        "id": audit_id,
        "plan_id": plan_id,
        "incident_id": incident_id,
        "event_type": event_type,
        "actor": actor,
        "details": details,
        "timestamp": now_iso,
    }


def get_audit_logs(
    plan_id: str | None = None,
    incident_id: str | None = None,
    limit: int = 50,
    custom_path: str | None = None,
) -> list[dict[str, Any]]:
    query = "SELECT * FROM remediation_audit_logs"
    conditions = []
    params: list[Any] = []

    if plan_id:
        conditions.append("plan_id = ?")
        params.append(plan_id)
    if incident_id:
        conditions.append("incident_id = ?")
        params.append(incident_id)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)

    query += " ORDER BY timestamp DESC LIMIT ?"
    params.append(limit)

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(query, params)
        rows = cursor.fetchall()
        return [_parse_audit_row(r) for r in rows if r is not None]  # type: ignore


def find_active_plan_for_resource(
    target_namespace: str,
    target_resource_type: str,
    target_resource_name: str,
    exclude_plan_id: str | None = None,
    custom_path: str | None = None,
) -> dict[str, Any] | None:
    query = """
        SELECT * FROM remediation_plans
        WHERE LOWER(target_namespace) = LOWER(?)
          AND LOWER(target_resource_type) = LOWER(?)
          AND LOWER(target_resource_name) = LOWER(?)
          AND status IN ('executing', 'verifying')
    """
    params: list[Any] = [target_namespace, target_resource_type, target_resource_name]
    if exclude_plan_id:
        query += " AND id != ?"
        params.append(exclude_plan_id)
    query += " ORDER BY created_at DESC LIMIT 1"

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(query, params)
        row = cursor.fetchone()
        return _parse_plan_row(row) if row else None


def count_recent_autonomous_actions(
    hours: int = 1,
    custom_path: str | None = None,
) -> int:
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()
    query = """
        SELECT COUNT(*) FROM remediation_plans
        WHERE execution_mode = 'autonomous'
          AND status IN ('executing', 'verifying', 'succeeded')
          AND created_at >= ?
    """
    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(query, (cutoff,))
        return cursor.fetchone()[0]

