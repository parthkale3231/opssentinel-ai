# OpsSentinel AI — Recruiter Demonstration Runbook & Portfolio Playbook

> **Autonomous Cloud Infrastructure Reliability & Self-Healing Platform**  
> *Designed for DevOps, SRE, and Cloud Platform Engineering Showcase*

---

## 1. Executive Summary & 30-Second Elevator Pitch

> *"OpsSentinel AI is an autonomous cloud reliability platform that cuts Mean Time to Detect (MTTD) and Mean Time to Resolve (MTTR) from hours to seconds.*  
>  
> *When Kubernetes workloads fail — whether due to invalid image tags, crash loops, or resource starvation — OpsSentinel scrapes real-time telemetry through Prometheus and Kube-State-Metrics, deduplicates alerts using stable fingerprinting, performs AI-assisted root-cause diagnosis with explainable evidence, and executes policy-gated recovery without manual operator toil."*

---

## 2. 5-Minute Live Recruiter Demo Script

Follow this step-by-step walkthrough during an interview, screen share, or video recording:

```mermaid
flowchart LR
    A["1. Dashboard Overview"] --> B["2. Cluster Health & Metrics"]
    B --> C["3. Incident Detection & Deduplication"]
    C --> D["4. AI Diagnosis Drawer (92%)"]
    D --> E["5. Controlled Recovery & Telemetry Resolution"]
    E --> F["6. Post-Mortem Audit Trail"]
```

### Scene 1: The Modern Observability & Dashboard Overview (1 Min)
- **Action**: Open the OpsSentinel React Dashboard at [http://localhost:5173](http://localhost:5173).
- **Talking Points**:
  - *"OpsSentinel integrates directly with the live Kubernetes cluster and Prometheus telemetry."*
  - *"Notice the top-level metric counters: Active Clusters, Total Pods, Open Incidents, and MTTD/MTTR indicators."*
  - Show the live CPU/Memory telemetry feed powered by Prometheus backend scraping (`10/10 targets UP`).

### Scene 2: Live Incident Detection & Fingerprint Deduplication (1 Min)
- **Action**: Navigate to the **Incidents** tab or filter by namespace `opssentinel-lab`.
- **Talking Points**:
  - *"Traditional monitoring suffers from alert fatigue — firing hundreds of duplicate Slack messages or PagerDuty pages."*
  - *"OpsSentinel solves this with cryptographic fingerprinting (`SHA-256` of resource type, namespace, name, and error rule). When cluster scans re-run, existing incidents increment their occurrence count rather than flooding the database with duplicate tickets."*
  - Show `occurrence_count: 2`, `new_incidents: 0`, and `severity: HIGH`.

### Scene 3: The AI Diagnosis Engine & Evidence Trail (1.5 Min)
- **Action**: Click on incident `inc-d33f9675090b` (`Container app cannot pull image`) to open the **AI Diagnosis Drawer**.
- **Talking Points**:
  - *"OpsSentinel does not simply regurgitate raw error logs. Its diagnosis engine synthesizes container waiting states, Kubernetes Warning events, and cluster context."*
  - *"Here, it isolates the exact root cause: an invalid registry hostname (`opssentinel-registry.invalid`) causing DNS lookup failure on node resolver `172.19.0.1:53`."*
  - *"It assigns a calculated confidence score of **92%**, details the business impact, and outputs exact `kubectl` investigation commands and concrete remediation steps."*
  - *"Technical distinction: The system features deterministic rule-based heuristics that guarantee zero hallucination during active cluster outages, with LLM augmentation for unstructured log analysis."*

### Scene 4: Controlled Self-Healing & Telemetry Clearance (1 Min)
- **Action**: Demonstrate the remediation transition:
  - Show incident acknowledgment (`POST /api/v1/incidents/{id}/acknowledge`).
  - Cross-reference Prometheus: Show that `DeploymentUnavailable` was `firing` at [http://localhost:9090](http://localhost:9090).
  - Apply the safe, pre-cached remediation manifest (`workload-remediation.yaml`).
  - Watch the rollout succeed: Pod moves to `1/1 Running`.
  - Refresh Prometheus: Show that `DeploymentUnavailable` alert automatically resolved and cleared, and `kube_pod_container_status_waiting_reason` dropped to 0.

### Scene 5: Post-Mortem Auditing & Resolution (30 Sec)
- **Action**: Show the incident marked as `RESOLVED`.
- **Talking Points**:
  - *"Once recovery is verified by Kubernetes readiness gates and Prometheus metrics, the incident is closed."*
  - *"Crucially, the complete diagnosis history, evidence timeline, and timestamps (`first_seen_at`, `acknowledged_at`, `resolved_at`) remain permanently stored for compliance and SRE post-mortem reviews."*

---

## 3. Architecture & Key Technical Decisions

| Design Decision | Why It Was Chosen | Recruiter / SRE Impact |
| :--- | :--- | :--- |
| **Local-First (Kind) to Cloud (AWS EKS)** | Allows deterministic, zero-cost chaos drills and failure simulation without runaway AWS cloud bills. | Demonstrates cost-conscious cloud architecture and rapid feedback loops. |
| **Deterministic Heuristics + LLM RAG** | Outages require predictable, fast diagnosis. Hallucinating an incorrect fix during downtime is fatal. | Shows real-world production maturity: AI is advisory and grounded in cluster evidence. |
| **Cryptographic Fingerprinting** | Hashes `(rule_type, namespace, resource_type, resource_name, container)` to match recurrent errors. | Eliminates alert fatigue; groups cascading failures into single actionable incidents. |
| **Decoupled Observability Stack** | Prometheus v2.51, Grafana v10.4, Node Exporter, and KSM run in an isolated `monitoring` namespace with dedicated 10Gi PVC. | Follows SRE best practice: monitoring must survive workload outages. |
| **Hardened Pod Security Context** | `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, `capabilities: drop: ["ALL"]`. | Demonstrates DevSecOps compliance (NIST/CIS Kubernetes benchmarks). |

---

## 4. Verified Quantitative Metrics

These are actual, verified numbers from our test runs on `kind-kind-kubemind`:

```
================================================================================
                    OPS SENTINEL VERIFICATION BENCHMARKS
================================================================================
[x] Prometheus Scrape Targets:     10 / 10 Healthy (UP = 1)
[x] Alert Rules Active:            8 Production Rules Loaded
[x] Grafana Provisioned:           5 Custom Production Dashboards
[x] Prometheus Storage:            10Gi PVC (100% Bound on standard StorageClass)
[x] Backend Test Suite:            31 / 31 Tests Passing (100% Success)
[x] Frontend Quality:              0 ESLint Warnings / 0 Errors, Clean Build
[x] Failure Induction Detection:   Sub-15 second detection via KSM & Pod Scraper
[x] AI Diagnosis Confidence:       92% Calculated Confidence Score
[x] Alert Deduplication Rate:      100% (0 Duplicate Incidents on Re-scans)
[x] Recovery Verification:         Pod Rollout to 1/1 Running; Prometheus Alert Cleared
================================================================================
```

---

## 5. Technical Interview Q&A Cheatsheet

### Q1: *"How do you prevent the platform from making destructive automated changes?"*
> **Answer**:  
> *"OpsSentinel operates under a strict **Policy-Gated Self-Healing** paradigm. The AI Diagnosis Engine is strictly **advisory** — it generates explanations, evidence, and remediation plans, but cannot mutate Kubernetes resources without passing through policy validation.  
> Non-destructive actions (such as restarting a crash-looping pod or rolling back an unready deployment) can be automated under strict rate limits, while high-risk mutations (like schema changes or cluster drain) mandate explicit operator approval in the dashboard."*

### Q2: *"How did you handle Prometheus scraping in a hybrid local/container setup?"*
> **Answer**:  
> *"In local development, the FastAPI backend runs on the host while Prometheus runs inside the Kind Docker container. To allow Prometheus to scrape the backend at `/metrics`, we provisioned a dedicated Kubernetes headless Service and Endpoints pointing to the Docker gateway bridge IP (`172.19.0.1:8000`), achieving a seamless 10/10 target health without modifying application code."*

### Q3: *"What was a challenging low-level bug you solved during cluster setup?"*
> **Answer**:  
> *"When deploying the observability stack on WSL2/Kind, `kube-proxy` crashed with `too many open files` due to WSL2's low default inotify instance limits (`fs.inotify.max_user_instances=128`). We diagnosed this using `kubectl describe` and container logs, elevated node sysctl parameters to `8192` instances and `1048576` watches, and stabilized all cluster networking components."*

### Q4: *"How does OpsSentinel compare to Datadog or Dynatrace?"*
> **Answer**:  
> *"Enterprise APMs like Datadog excel at dashboards and tracing, but remediation remains overwhelmingly manual or relies on rigid webhooks. OpsSentinel bridges the gap between observability and resolution: it directly links Prometheus telemetry to an explainable AI diagnosis engine that generates targeted `kubectl` commands and validated remediation plans tailored to Kubernetes failure modes."*

---

## 6. Local Quickstart Commands for Demonstrators

```bash
# 1. Start Prometheus and Grafana Port-Forwards (WSL/Linux):
kubectl port-forward svc/prometheus 9090:9090 -n monitoring --address 0.0.0.0 &
kubectl port-forward svc/grafana 3000:3000 -n monitoring --address 0.0.0.0 &

# 2. Start OpsSentinel Backend (WSL/Linux):
cd applications/opssentinel/backend
source .venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 &

# 3. Start OpsSentinel Frontend (Windows/Host):
cd applications/opssentinel/frontend
npm run dev

# 4. Trigger Cluster Incident Scan:
curl -X POST http://localhost:8000/api/v1/incidents/scan

# 5. Access UI:
# Open http://localhost:5173 in any browser
```
