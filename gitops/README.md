# OpsSentinel AI — GitOps (ArgoCD + Kustomize)

This directory defines the declarative GitOps configuration managed by **ArgoCD** for `https://github.com/parthkale3231/opssentinel-ai.git`.

## Directory Layout

```text
gitops/
├── root-app.yaml                      # ArgoCD App-of-Apps bootstrap manifest
├── projects/
│   └── opssentinel-project.yaml       # Scoped ArgoCD AppProject
├── applications/
│   ├── demostore-dev.yaml             # Auto-synced DemoStore (dev)
│   ├── opssentinel-dev.yaml           # Auto-synced OpsSentinel platform + RBAC (dev)
│   ├── showcase-platform.yaml         # Manual/approval-gated Showcase release
│   ├── monitoring.yaml                # Auto-healed Prometheus + Grafana + KSM stack
│   └── rbac.yaml                      # Remediation controller RBAC
└── environments/
    ├── dev/                           # Kustomize dev overlays (auto-sync)
    │   ├── kustomization.yaml
    │   ├── demostore/kustomization.yaml
    │   └── opssentinel/kustomization.yaml
    └── showcase/                      # Kustomize showcase overlays (manual promotion)
        ├── kustomization.yaml
        ├── demostore/kustomization.yaml
        └── opssentinel/kustomization.yaml
```

## Bootstrap ArgoCD (Local Kind or EKS)

```bash
# 1. Install ArgoCD via Helm
helm repo add argo https://argoproj.github.io/argo-helm
helm repo update
helm upgrade --install argocd argo/argo-cd \
  -n argocd --create-namespace \
  --set server.insecure=true

# 2. Apply the AppProject and Applications
kubectl apply -f gitops/projects/opssentinel-project.yaml
kubectl apply -f gitops/applications/rbac.yaml
kubectl apply -f gitops/applications/demostore-dev.yaml
```

## Rollback & Drift Reconciliation

- **Self-Healing:** Enabled on `dev`, `monitoring`, and `rbac` applications (`selfHeal: true`), automatically reverting out-of-band `kubectl` drift.
- **Approval-Gated Showcase:** `opssentinel-showcase` intentionally omits `automated` sync so production-style promotions require explicit operator approval in ArgoCD UI/CLI.
- **Git Rollback:** Revert the image tag commit in `gitops/environments/<env>/kustomization.yaml` (`git revert <sha> && git push`) to trigger deterministic rollback.
