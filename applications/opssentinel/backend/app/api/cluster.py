from fastapi import APIRouter, HTTPException
from kubernetes.client.exceptions import ApiException

from app.services.kubernetes import get_cluster_overview

router = APIRouter(prefix="/cluster", tags=["Cluster"])


@router.get("/overview")
def cluster_overview():
    try:
        return get_cluster_overview()
    except (ApiException, OSError, Exception) as exc:
        raise HTTPException(status_code=503, detail=str(exc)[:300])
