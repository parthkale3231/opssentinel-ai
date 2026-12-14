from fastapi import APIRouter, HTTPException
from app.services.kubernetes import list_nodes

router = APIRouter(prefix="/nodes", tags=["Nodes"])


@router.get("")
def nodes():
    try:
        return {"items": list_nodes()}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)[:300])
