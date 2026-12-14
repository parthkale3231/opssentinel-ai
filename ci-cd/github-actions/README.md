Documented in [`.github/workflows/`](../../.github/workflows):

- [`validate.yml`](../../.github/workflows/validate.yml): Pull-request and branch validation (DemoStore & OpsSentinel pytest, Frontend lint & Vite build, Terraform fmt & validate, Kustomize & Helm lint, Trivy FS scan, Checkov IaC scan)
- [`demostore-ci.yml`](../../.github/workflows/demostore-ci.yml): DemoStore test, Docker build, Trivy image scan, optional OIDC ECR push & GitOps promotion
- [`opssentinel-ci.yml`](../../.github/workflows/opssentinel-ci.yml): OpsSentinel backend/frontend test, matrix Docker build, Trivy image scan, optional OIDC ECR push & GitOps promotion
