# OpsSentinel Observability Stack

This directory contains the production-grade observability architecture and manifests for **OpsSentinel AI**. The stack provides continuous telemetry, health monitoring, operational alerts, and analytical dashboards for Kubernetes infrastructure and application workloads.

---

## 1. Observability Architecture

```mermaid
flowchart TD
    subgraph Kubernetes Cluster
        subgraph Monitoring Namespace
            prom[Prometheus Server\n:9090]
            ksm[kube-state-metrics\n:8080]
            grafana[Grafana Dashboard\n:3000]
        end

        subgraph Cluster Nodes
            cadvisor[Kubelet cAdvisor\n:10250]
            node_exporter[Node Exporter\n:9100]
        end

        subgraph Application Workloads
            demostore[DemoStore API\n:8000 /metrics]
            opssentinel[OpsSentinel Backend\n:8000 /metrics]
        end
    end

    node_exporter -->|Node CPU & Memory| prom
    cadvisor -->|Container CPU & Memory| prom
    ksm -->|Pods, Nodes, Deployments State| prom
    demostore -->|HTTP Traffic, Latency, Errors| prom
    opssentinel -->|API Performance & Status| prom

    prom -->|PromQL Queries| grafana
    prom -->|PromQL Telemetry| opssentinel_app[OpsSentinel AI App]
    prom -->|Rule Evaluations| alerts[Prometheus Alerts]
```

### Components

1. **Prometheus Server (`prom/prometheus:v2.51.0`)**
   - Scrapes cluster, node, container, and application metrics on a 15-second interval.
   - Evaluates alerting rules every 15 seconds.
   - Configured with 15-day TSDB retention (`--storage.tsdb.retention.time=15d`) backed by a dedicated 10Gi PersistentVolumeClaim (`standard` StorageClass).
   - Resources: 100m CPU request / 500m limit, 256Mi memory request / 1024Mi limit.
   - Targets marked `down` via standard Prometheus `up` gauge; unavailable metrics produce absent time series (no synthetic zero values).

2. **Kube-State-Metrics (`registry.k8s.io/kube-state-metrics/kube-state-metrics:v2.12.0`)**
   - Listens to the Kubernetes API server and generates metrics on the state of deployments, pods, nodes, containers, namespaces, and replica counts.
   - Provides status, phase, and restart counters.

3. **Node Exporter (`quay.io/prometheus/node-exporter:v1.7.0`)**
   - DaemonSet deployed with host network and host PID access.
   - Hardened with `readOnlyRootFilesystem: true`, non-root execution (`runAsUser: 65534`), and read-only host mounts (`/proc`, `/sys`, `/`).
   - Exposes raw host hardware and OS metrics, specifically `node_cpu_seconds_total`, `node_memory_MemAvailable_bytes`, and `node_memory_MemTotal_bytes`.

4. **Kubelet cAdvisor (Embedded in Kubelet)**
   - Collects per-container CPU usage (`container_cpu_usage_seconds_total`) and memory working set (`container_memory_working_set_bytes`).

5. **Grafana (`grafana/grafana:10.4.1`)**
   - Auto-provisioned with Prometheus as the default data source (`uid: prometheus`).
   - Pre-loaded with 5 operational dashboards mounted at `/etc/grafana/dashboards` (isolated from `/var/lib/grafana` storage).
   - Admin credentials managed via Kubernetes Secret `grafana-admin-secret`.

6. **Application Telemetry Exporters**
   - **DemoStore API**: Exposes `/metrics` with `demostore_http_requests_total`, `demostore_http_request_duration_seconds`, `demostore_http_errors_total`.
   - **OpsSentinel Backend**: Exposes `/metrics` with `opssentinel_http_requests_total`, `opssentinel_http_request_duration_seconds`, `opssentinel_http_errors_total`.

---

## 2. Resource Requirements & Port Allocation

| Component | Port | Protocol | CPU Request | CPU Limit | Memory Request | Memory Limit |
|---|---|---|---|---|---|---|
| **Prometheus** | `9090` | TCP (HTTP) | `100m` | `500m` | `256Mi` | `1024Mi` |
| **Kube-State-Metrics** | `8080`, `8081` | TCP (HTTP) | `50m` | `200m` | `64Mi` | `128Mi` |
| **Node Exporter** | `9100` | TCP (HTTP) | `50m` | `150m` | `64Mi` | `128Mi` |
| **Grafana** | `3000` | TCP (HTTP) | `100m` | `300m` | `128Mi` | `256Mi` |

**Total Stack Footprint:**
- **CPU:** `300m` request / `1150m` limit (optimized for local Kind and cloud EKS clusters).
- **Memory:** `512Mi` request / `1536Mi` limit.
- **Storage:** `10Gi` PersistentVolumeClaim for Prometheus TSDB (`standard` StorageClass).

---

## 3. Prometheus Alert Rules

Configured in `observability/prometheus/rules/alerts.yml`:

| Alert Name | Severity | Condition / PromQL Expression | Duration | Impact |
|---|---|---|---|---|
| `NodeUnavailable` | `critical` | `kube_node_status_condition{condition="Ready",status="true"} == 0` | `1m` | Worker node became NotReady |
| `PodCrashLooping` | `critical` | `kube_pod_container_status_waiting_reason{reason="CrashLoopBackOff"} == 1` | `2m` | Pod repeatedly failing on startup |
| `HighRestartRate` | `high` | `rate(kube_pod_container_status_restarts_total[5m]) * 60 > 2` | `5m` | Container restarting > 2 times per minute |
| `DeploymentUnavailable` | `high` | `kube_deployment_status_replicas_available < kube_deployment_spec_replicas` | `5m` | Missing desired replicas |
| `HighCPUUtilization` | `high` | `100 - (avg by (instance)(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100) > 85` | `5m` | Sustained CPU saturation > 85% |
| `HighMemoryUtilization` | `high` | `(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100 > 85` | `5m` | Sustained Memory saturation > 85% |
| `APIHighLatency` | `medium` | P95 latency > 1.0s across DemoStore or OpsSentinel | `5m` | Slow user or agent transactions |
| `APIErrors` | `high` | Error rate > 5% or sustained OpsSentinel errors | `5m` | Service degrading or failing requests |

---

## 4. Grafana Dashboards

The following dashboards are defined in `observability/grafana/dashboards/`:

1. **`cluster-health.json` (UID: `opssentinel-cluster-health`)**
   - Ready Nodes vs Total Nodes gauge
   - Running vs Total Pods gauge
   - Pending / Failed Pod count
   - Active firing alerts indicator
   - Pod phase state distribution over time
   - Prometheus scrape target health table

2. **`node-resources.json` (UID: `opssentinel-node-resources`)**
   - Real-time Node CPU utilization % gauge
   - Real-time Node Memory utilization % gauge
   - Total vs Available node memory gauges
   - Multi-core CPU utilization time series
   - Memory breakdown (Used vs Available) stacked graph

3. **`pod-resources.json` (UID: `opssentinel-pod-resources`)**
   - Top 10 Pods by CPU usage (cores)
   - Top 10 Pods by Memory working set (bytes)
   - Aggregate CPU usage grouped by namespace
   - Aggregate Memory working set grouped by namespace

4. **`deployments-availability.json` (UID: `opssentinel-deployments-availability`)**
   - Desired vs Available replica step-line chart
   - Table of degraded deployments
   - Container restart rate (restarts/min)
   - Active crash-looping containers stat

5. **`api-metrics.json` (UID: `opssentinel-api-metrics`)**
   - API Request throughput (req/sec) across endpoints
   - Latency percentiles: p50, p90, p95, p99
   - HTTP response status code breakdown (2xx, 4xx, 5xx)
   - HTTP Error Rate (%)

---

## 5. OpsSentinel Backend Compatibility

The OpsSentinel backend queries Prometheus in `applications/opssentinel/backend/app/services/prometheus.py`:

```python
# Cluster CPU
'100 - (avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)'

# Cluster Memory
'(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100'

# Pod CPU
'sum(rate(container_cpu_usage_seconds_total{container!="", pod!=""}[5m])) by (namespace, pod)'

# Pod Memory
'sum(container_memory_working_set_bytes{container!="", pod!=""}) by (namespace, pod)'
```

- When running locally against Kind, port-forward Prometheus port 9090 (`http://localhost:9090`).
- When running inside Kubernetes, set `PROMETHEUS_URL=http://prometheus.monitoring.svc.cluster.local:9090`.

---

## 6. Deployment & Verification Instructions

> [!IMPORTANT]
> The manifests have been created and validated client-side. Follow these exact commands when authorized to apply them to your cluster.

### A. Client-Side Dry Run (Safety Check)
```bash
kubectl apply -k kubernetes/base/monitoring --dry-run=client
```

### B. Deploy Observability Stack
```bash
kubectl apply -k kubernetes/base/monitoring
```

### C. Verify Deployment Rollout
```bash
kubectl rollout status deployment/prometheus -n monitoring --timeout=120s
kubectl rollout status deployment/kube-state-metrics -n monitoring --timeout=120s
kubectl rollout status daemonset/node-exporter -n monitoring --timeout=120s
kubectl rollout status deployment/grafana -n monitoring --timeout=120s
```

### D. Verify Pods & Services
```bash
kubectl get pods,svc -n monitoring
```

### E. Port-Forwarding for Local Access
```bash
# Prometheus Web UI & API
kubectl port-forward svc/prometheus 9090:9090 -n monitoring &

# Grafana Web Dashboard
kubectl port-forward svc/grafana 3000:3000 -n monitoring &
```

- **Prometheus UI:** `http://localhost:9090`
- **Grafana UI:** `http://localhost:3000` (Default credentials: `admin` / `admin`)
- **OpsSentinel Dashboard:** `http://localhost:5173`
