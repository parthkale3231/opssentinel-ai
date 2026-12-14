import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.db.database import get_db_connection


def _parse_row(row: Any) -> dict[str, Any]:
    if row is None:
        return {}
    data = dict(row)
    for field in ("evidence_summary", "investigation_steps", "recommended_remediation"):
        if isinstance(data.get(field), str):
            try:
                data[field] = json.loads(data[field])
            except json.JSONDecodeError:
                data[field] = []
    return data


def get_diagnosis_by_incident_id(
    incident_id: str, custom_path: str | None = None
) -> dict[str, Any] | None:
    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM diagnoses WHERE incident_id = ?",
            (incident_id,),
        )
        row = cursor.fetchone()
        return _parse_row(row) if row else None


def save_diagnosis(
    incident_id: str,
    probable_root_cause: str,
    evidence_summary: list[str],
    impact_and_risk: str,
    investigation_steps: list[str],
    recommended_remediation: list[str],
    confidence_score: int,
    provider: str,
    custom_path: str | None = None,
) -> dict[str, Any]:
    diag_id = f"diag-{uuid.uuid4().hex[:12]}"
    now_iso = datetime.now(timezone.utc).isoformat()

    ev_json = json.dumps(evidence_summary or [])
    inv_json = json.dumps(investigation_steps or [])
    rem_json = json.dumps(recommended_remediation or [])

    with get_db_connection(custom_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO diagnoses (
                id, incident_id, probable_root_cause, evidence_summary,
                impact_and_risk, investigation_steps, recommended_remediation,
                confidence_score, provider, diagnosed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(incident_id) DO UPDATE SET
                probable_root_cause = excluded.probable_root_cause,
                evidence_summary = excluded.evidence_summary,
                impact_and_risk = excluded.impact_and_risk,
                investigation_steps = excluded.investigation_steps,
                recommended_remediation = excluded.recommended_remediation,
                confidence_score = excluded.confidence_score,
                provider = excluded.provider,
                diagnosed_at = excluded.diagnosed_at
            """,
            (
                diag_id,
                incident_id,
                probable_root_cause,
                ev_json,
                impact_and_risk,
                inv_json,
                rem_json,
                confidence_score,
                provider,
                now_iso,
            ),
        )
        cursor.execute(
            "SELECT * FROM diagnoses WHERE incident_id = ?",
            (incident_id,),
        )
        return _parse_row(cursor.fetchone())
