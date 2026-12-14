from fastapi import APIRouter, HTTPException, Query

from app.services.kubernetes import list_pods, list_deployments

router = APIRouter(prefix="/workloads", tags=["Workloads"])


@router.get("/pods")
def pods(namespace: str | None = Query(default=None)):
    try:
        return {"items": list_pods(namespace)}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)[:300])


@router.get("/deployments")
def deployments(namespace: str | None = Query(default=None)):
    try:
        return {"items": list_deployments(namespace)}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)[:300])
