# OpsSentinel AI Backend

FastAPI backend service for OpsSentinel AI providing real-time Kubernetes monitoring, Prometheus telemetry integration, and automated incident management.

---

## Features

- **Kubernetes Telemetry (Read-Only):** Cluster overview, node states, pods, deployments, and warning events.
- **Prometheus Metrics:** Real-time cluster CPU and memory overview, pod metrics, and historical telemetry series with graceful degradation.
- **Incident Detection Engine:** Continuous, non-invasive detection of container crashes, image pull errors, scheduling delays, failed pods, node issues, and warning events.
- **Deduplication & Lifecycle:** SHA-256 fingerprinting prevents alert fatigue. Incidents transition cleanly across `open`, `acknowledged`, and `resolved`.
- **Isolated SQLite Persistence:** Dedicated OpsSentinel incident database ensuring zero impact on existing workloads or DemoStore databases.

---

## Configuration

Configured via environment variables or a `.env` file:

| Variable | Default | Description |
|---|---|---|
| `KUBERNETES_CONTEXT` | `kind-kind-kubemind` | Kubernetes context name or cluster target |
| `PROMETHEUS_URL` | `http://localhost:9090` | Prometheus server base URL |
| `PROMETHEUS_TIMEOUT_SECONDS` | `3.0` | Timeout for Prometheus HTTP requests |
| `INCIDENTS_DB_PATH` | `opssentinel_incidents.db` | Path to the isolated SQLite incident database |
| `INCIDENT_PENDING_THRESHOLD_SECONDS` | `300` | Seconds before a Pending pod is flagged (default: 5 min) |
| `INCIDENT_RESTART_THRESHOLD` | `5` | Restart count threshold to trigger elevated restart warning |
| `AI_PROVIDER` | `deterministic` | Diagnosis provider (`deterministic` or LLM provider) |
| `AI_API_KEY` | `None` | Optional LLM API key for external AI provider |
| `AI_MODEL` | `gemini-1.5-flash` | Target model name when using external LLM |
| `AI_TIMEOUT_SECONDS` | `10.0` | Timeout for external AI requests before fallback |

---

## Detection Rules

| Rule Type | Severity | Condition Trigger |
|---|---|---|
| `container_crashloopbackoff` | `critical` | Pod container waiting reason is `CrashLoopBackOff` |
| `container_createcontainerconfigerror` | `high` | Pod container waiting reason is `CreateContainerConfigError` (e.g. missing Secret/ConfigMap) |
| `container_image_pull_backoff` | `high` | Container waiting reason is `ImagePullBackOff` or `ErrImagePull` |
| `pod_pending_timeout` | `high` | Pod in `Pending` phase longer than `INCIDENT_PENDING_THRESHOLD_SECONDS` |
| `pod_failed` | `critical` | Pod status phase is `Failed` |
| `container_high_restarts` | `medium` / `high` | Container restart count >= `INCIDENT_RESTART_THRESHOLD` (high if >= 20) |
| `node_not_ready` | `critical` | Node `Ready` condition is not `True` |
| `event_<reason>` | `medium` / `high` | Kubernetes Warning event (e.g., `FailedScheduling`, `Unhealthy`, `BackOff`) |

---

## REST API Endpoints

### Health & Information
- `GET /` — API service info & docs link
- `GET /health` & `GET /api/v1/health` — Health probe

### Cluster & Workloads
- `GET /api/v1/cluster/overview` — Cluster summary (nodes, pods, K8s version)
- `GET /api/v1/nodes` — Node list with roles, conditions, and capacity
- `GET /api/v1/workloads/pods` — Monitored pods across all namespaces
- `GET /api/v1/workloads/deployments` — Deployment rollout status and replica counts

### Metrics (Prometheus)
- `GET /api/v1/metrics/health` — Prometheus connectivity status
- `GET /api/v1/metrics/overview` — Current CPU & memory utilization percentages
- `GET /api/v1/metrics/pods` — Container CPU cores & memory bytes per pod
- `GET /api/v1/metrics/history?range={1h|6h|24h|7d}` — Historical utilization series

### Incidents & AI Diagnosis
- `GET /api/v1/incidents` — List tracked incidents with query filters (`status`, `severity`, `namespace`, `resource_type`, `limit`, `offset`)
- `GET /api/v1/incidents/{id}` — Full incident details with rich evidence payload
- `POST /api/v1/incidents/scan` — Execute on-demand incident detection scan against live cluster
- `POST /api/v1/incidents/{id}/acknowledge` — Transition incident to `acknowledged`
- `POST /api/v1/incidents/{id}/resolve` — Transition incident to `resolved`
- `POST /api/v1/incidents/{id}/diagnose?refresh={true|false}` — Perform AI root-cause analysis (cached by default; `refresh=true` re-evaluates)
- `GET /api/v1/incidents/{id}/diagnosis` — Retrieve stored diagnosis results, investigation steps, and recommendations

---

## Run Locally

```bash
# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r requirements-dev.txt

# Run server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive OpenAPI documentation is available at `http://localhost:8000/docs`.

---

## Run Tests

```bash
source .venv/bin/activate
python -m pytest -v
```

All tests mock cluster and metric services, executing without modifying external environments.
