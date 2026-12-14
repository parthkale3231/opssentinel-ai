from fastapi import APIRouter, Query

from app.services.prometheus import (
    check_prometheus_health,
    get_cluster_metrics_overview,
    get_historical_metrics,
    get_pod_metrics,
)

router = APIRouter(prefix="/metrics", tags=["Metrics"])


@router.get("/health")
def metrics_health():
    return check_prometheus_health()


@router.get("/overview")
def metrics_overview():
    return get_cluster_metrics_overview()


@router.get("/pods")
def pod_metrics(namespace: str | None = Query(default=None)):
    return get_pod_metrics(namespace)


@router.get("/history")
def historical_metrics(
    range: str = Query(default="24h", pattern="^(1h|6h|24h|7d)$")
):
    return get_historical_metrics(range)
