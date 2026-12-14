from typing import Any

from app.db import diagnosis_repository, incident_repository
from app.db.database import init_db
from app.services import diagnosis_engine


def get_diagnosis(
    incident_id: str, custom_db_path: str | None = None
) -> dict[str, Any] | None:
    init_db(custom_db_path)
    return diagnosis_repository.get_diagnosis_by_incident_id(
        incident_id, custom_path=custom_db_path
    )


def diagnose_incident(
    incident_id: str,
    refresh: bool = False,
    custom_db_path: str | None = None,
    api_key_override: str | None = None,
    model_override: str | None = None,
    require_ai: bool = False,
) -> dict[str, Any] | None:
    init_db(custom_db_path)

    # 1. Verify incident exists
    incident = incident_repository.get_incident(
        incident_id, custom_path=custom_db_path
    )
    if not incident:
        return None

    # 2. Return cached diagnosis unless refresh is requested
    if not refresh:
        existing = diagnosis_repository.get_diagnosis_by_incident_id(
            incident_id, custom_path=custom_db_path
        )
        if existing:
            return existing

    # 3. Execute diagnosis engine
    diag_result = diagnosis_engine.run_diagnosis(
        incident,
        api_key_override=api_key_override,
        model_override=model_override,
        require_ai=require_ai,
    )

    # 4. Save and return
    saved = diagnosis_repository.save_diagnosis(
        incident_id=incident_id,
        probable_root_cause=diag_result.probable_root_cause,
        evidence_summary=diag_result.evidence_summary,
        impact_and_risk=diag_result.impact_and_risk,
        investigation_steps=diag_result.investigation_steps,
        recommended_remediation=diag_result.recommended_remediation,
        confidence_score=diag_result.confidence_score,
        provider=diag_result.provider,
        custom_path=custom_db_path,
    )
    return saved
