from __future__ import annotations

import time
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest
from starlette.requests import Request
from starlette.responses import Response

HTTP_REQUEST_COUNT = Counter(
    "opssentinel_http_requests_total",
    "Total number of HTTP requests processed by OpsSentinel API.",
    labelnames=("method", "endpoint", "status_code"),
)

HTTP_REQUEST_LATENCY = Histogram(
    "opssentinel_http_request_duration_seconds",
    "HTTP request latency in seconds for OpsSentinel API.",
    labelnames=("method", "endpoint"),
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0),
)

HTTP_ERROR_COUNT = Counter(
    "opssentinel_http_errors_total",
    "Total number of HTTP 4xx/5xx errors in OpsSentinel API.",
    labelnames=("error_type",),
)


def metrics_payload() -> bytes:
    return generate_latest()
