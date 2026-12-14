from datetime import datetime
from pydantic import BaseModel, Field


class DiagnosisResponse(BaseModel):
    id: str
    incident_id: str
    probable_root_cause: str
    evidence_summary: list[str] = Field(default_factory=list)
    impact_and_risk: str
    investigation_steps: list[str] = Field(default_factory=list)
    recommended_remediation: list[str] = Field(default_factory=list)
    confidence_score: int = Field(ge=0, le=100)
    provider: str
    diagnosed_at: datetime
