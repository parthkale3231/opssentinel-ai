import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import Response

from app.api import ai, cluster, incidents, metrics, nodes, remediations, workloads
from app.db.database import init_db
from app.monitoring.metrics import (
    HTTP_ERROR_COUNT,
    HTTP_REQUEST_COUNT,
    HTTP_REQUEST_LATENCY,
    metrics_payload,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize SQLite database for incidents
    init_db()
    yield


app = FastAPI(
    title="OpsSentinel AI API",
    version="1.0.0",
    description="Kubernetes monitoring, metrics, and operations API",
    lifespan=lifespan,
)


@app.middleware("http")
async def prometheus_metrics_middleware(request: Request, call_next):
    if request.url.path == "/metrics":
        return await call_next(request)

    start = time.perf_counter()
    response = await call_next(request)
    duration = time.perf_counter() - start

    endpoint = request.url.path
    status_code = str(response.status_code)

    HTTP_REQUEST_COUNT.labels(
        method=request.method,
        endpoint=endpoint,
        status_code=status_code,
    ).inc()
    HTTP_REQUEST_LATENCY.labels(
        method=request.method,
        endpoint=endpoint,
    ).observe(duration)

    if response.status_code >= 400:
        error_type = "client_error" if response.status_code < 500 else "server_error"
        HTTP_ERROR_COUNT.labels(error_type=error_type).inc()

    return response


@app.get("/")
def root():
    return {"name": "OpsSentinel AI API", "docs": "/docs"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/api/v1/health")
def health_v1():
    return {"status": "healthy"}


@app.get("/metrics", include_in_schema=False)
def prometheus_metrics():
    return Response(
        content=metrics_payload(),
        media_type="text/plain; version=0.7.0; charset=utf-8",
    )


app.include_router(cluster.router, prefix="/api/v1")
app.include_router(nodes.router, prefix="/api/v1")
app.include_router(workloads.router, prefix="/api/v1")
app.include_router(metrics.router, prefix="/api/v1")
app.include_router(incidents.router, prefix="/api/v1")
app.include_router(ai.router, prefix="/api/v1")
app.include_router(remediations.router)
