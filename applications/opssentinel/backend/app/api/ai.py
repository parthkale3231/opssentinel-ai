from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.services import diagnosis_engine, incident_service

router = APIRouter(prefix="/ai", tags=["AI Diagnosis"])


class AiConfigUpdateRequest(BaseModel):
    api_key: str | None = Field(default=None, description="Google Gemini API key (stored in backend memory only)")
    model: str | None = Field(default=None, description="Gemini model identifier (e.g. gemini-2.5-flash)")
    verify: bool = Field(default=True, description="Validate API key against Gemini API before activating")


class CopilotRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    incident_id: str | None = Field(default=None)
    cluster_context: dict | None = Field(default=None)


@router.get("/config")
def get_ai_config(
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
    x_gemini_model: str | None = Header(default=None, alias="X-Gemini-Model"),
):
    """Return masked Gemini AI diagnosis engine configuration status."""
    return diagnosis_engine.get_ai_status(
        api_key_override=x_gemini_api_key,
        model_override=x_gemini_model,
    )


@router.post("/config")
def update_ai_config(payload: AiConfigUpdateRequest):
    """Configure (and optionally verify) Gemini API credentials for AI diagnosis."""
    current_key, current_model, _ = diagnosis_engine.get_effective_ai_config()
    target_key = payload.api_key.strip() if payload.api_key and payload.api_key.strip() else current_key
    target_model = payload.model.strip() if payload.model and payload.model.strip() else current_model

    if not target_key:
        raise HTTPException(status_code=400, detail="Gemini API key is required.")

    verified_info = None
    if payload.verify:
        try:
            verified_info = diagnosis_engine.verify_gemini_key(target_key, target_model)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    status = diagnosis_engine.set_runtime_ai_config(
        api_key=target_key,
        model=target_model,
        provider="gemini",
    )
    if verified_info:
        status["verified"] = True
        status["display_name"] = verified_info.get("display_name")
    return status


@router.delete("/config")
def delete_ai_config():
    """Clear in-memory runtime Gemini API configuration."""
    return diagnosis_engine.clear_runtime_ai_config()


@router.post("/copilot")
def ask_copilot(
    payload: CopilotRequest,
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
    x_gemini_model: str | None = Header(default=None, alias="X-Gemini-Model"),
):
    """Answer operator SRE questions using Gemini with live cluster and incident context."""
    total, items = incident_service.list_incidents(limit=25, offset=0)
    open_items = [i for i in items if i.get("status") != "resolved"]
    critical_items = [i for i in open_items if i.get("severity") == "critical"]

    selected_incident = None
    if payload.incident_id:
        selected_incident = incident_service.get_incident(payload.incident_id)

    ctx = {
        "total_incidents": total,
        "open_incidents": len(open_items),
        "critical_incidents": len(critical_items),
        "top_open_incidents": [
            {
                "id": i.get("id"),
                "title": i.get("title"),
                "severity": i.get("severity"),
                "namespace": i.get("namespace"),
                "resource": f"{i.get('resource_type')}/{i.get('resource_name')}",
                "rule_type": i.get("rule_type"),
            }
            for i in open_items[:6]
        ],
        "selected_incident": selected_incident,
        **(payload.cluster_context or {}),
    }

    try:
        return diagnosis_engine.ask_copilot_with_gemini(
            question=payload.question,
            context=ctx,
            api_key_override=x_gemini_api_key,
            model_override=x_gemini_model,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))
