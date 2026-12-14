from fastapi import APIRouter, Header, HTTPException, Query

from app.schemas.diagnosis import DiagnosisResponse
from app.schemas.incident import (
    IncidentListResponse,
    IncidentResponse,
    IncidentScanResponse,
    IncidentSeverity,
    IncidentStatus,
)
from app.services import diagnosis_service, incident_service

router = APIRouter(prefix="/incidents", tags=["Incidents"])


@router.get("", response_model=IncidentListResponse)
def get_incidents(
    status: IncidentStatus | None = Query(default=None),
    severity: IncidentSeverity | None = Query(default=None),
    namespace: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    """List all tracked incidents with optional filtering."""
    total, items = incident_service.list_incidents(
        status=status.value if status else None,
        severity=severity.value if severity else None,
        namespace=namespace,
        resource_type=resource_type,
        limit=limit,
        offset=offset,
    )
    return {"total": total, "items": items}


@router.post("/scan", response_model=IncidentScanResponse)
def scan_incidents():
    """Run detection engine against live cluster resources and update incident database."""
    try:
        result = incident_service.run_incident_scan()
        return result
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Incident detection scan failed: {str(exc)[:300]}",
        )


@router.get("/{incident_id}", response_model=IncidentResponse)
def get_incident(incident_id: str):
    """Retrieve detailed information for a specific incident."""
    incident = incident_service.get_incident(incident_id)
    if not incident:
        raise HTTPException(
            status_code=404,
            detail=f"Incident '{incident_id}' not found",
        )
    return incident


@router.post("/{incident_id}/acknowledge", response_model=IncidentResponse)
def acknowledge_incident(incident_id: str):
    """Acknowledge an open incident."""
    incident = incident_service.acknowledge_incident(incident_id)
    if not incident:
        raise HTTPException(
            status_code=404,
            detail=f"Incident '{incident_id}' not found",
        )
    return incident


@router.post("/{incident_id}/resolve", response_model=IncidentResponse)
def resolve_incident(incident_id: str):
    """Mark an incident as resolved."""
    incident = incident_service.resolve_incident(incident_id)
    if not incident:
        raise HTTPException(
            status_code=404,
            detail=f"Incident '{incident_id}' not found",
        )
    return incident


@router.post("/{incident_id}/diagnose", response_model=DiagnosisResponse)
def diagnose_incident(
    incident_id: str,
    refresh: bool = Query(default=False, description="Re-run diagnosis instead of using cached result"),
    require_ai: bool = Query(default=False, description="Fail with 502 instead of falling back if Gemini AI fails"),
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
    x_gemini_model: str | None = Header(default=None, alias="X-Gemini-Model"),
):
    """Perform root-cause analysis on an incident using Gemini AI and deterministic Kubernetes heuristics."""
    try:
        diag = diagnosis_service.diagnose_incident(
            incident_id,
            refresh=refresh,
            api_key_override=x_gemini_api_key,
            model_override=x_gemini_model,
            require_ai=require_ai,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    if not diag:
        raise HTTPException(
            status_code=404,
            detail=f"Incident '{incident_id}' not found",
        )
    return diag


@router.get("/{incident_id}/diagnosis", response_model=DiagnosisResponse)
def get_diagnosis(incident_id: str):
    """Retrieve existing diagnosis result for an incident."""
    diag = diagnosis_service.get_diagnosis(incident_id)
    if not diag:
        # Check if incident itself exists
        incident = incident_service.get_incident(incident_id)
        if not incident:
            raise HTTPException(
                status_code=404,
                detail=f"Incident '{incident_id}' not found",
            )
        raise HTTPException(
            status_code=404,
            detail=f"Incident '{incident_id}' has not been diagnosed yet. Call POST /api/v1/incidents/{incident_id}/diagnose first.",
        )
    return diag
