# OpsSentinel AI — CI/CD & GitOps Pipeline Guide

This directory contains the CI/CD pipeline definitions for automated testing, security scanning, container image builds, ECR publishing, and GitOps promotion.

## Workflows & Pipelines

| Pipeline | File | Trigger / Purpose |
|---|---|---|
| **GitHub Actions — Validate** | [`.github/workflows/validate.yml`](../.github/workflows/validate.yml) | PRs and pushes to `main`/`develop`: Python unit tests (`demostore` + `opssentinel`), frontend `oxlint` + Vite build, Terraform `fmt` & `validate`, Kustomize + Helm lint, Trivy FS scan, Checkov IaC scan |
| **GitHub Actions — DemoStore CI** | [`.github/workflows/demostore-ci.yml`](../.github/workflows/demostore-ci.yml) | Changes to `applications/demostore/backend/**`: pytest, Docker build, Trivy image scan, optional OIDC ECR push & GitOps bump |
| **GitHub Actions — OpsSentinel CI** | [`.github/workflows/opssentinel-ci.yml`](../.github/workflows/opssentinel-ci.yml) | Changes to `applications/opssentinel/**`: backend pytest, frontend lint/build, matrix Docker builds & Trivy scans, optional OIDC ECR push & GitOps bump |
| **Jenkins Declarative Pipeline** | [`ci-cd/jenkins/Jenkinsfile`](jenkins/Jenkinsfile) | Full enterprise build pipeline: parallel unit tests, Terraform validation, Trivy FS/image scans, optional SonarQube scan, short-lived AWS IAM ECR push with immutable image digests, and GitOps overlay update |

## GitHub Repository Variables & Secrets (for AWS ECR + Auto-GitOps)

By default, all validation, unit tests, container builds, and Trivy security scans execute without requiring AWS credentials.
To enable automated ECR image publishing and GitOps commits from GitHub Actions on `main`:

1. **Repository Secret:**
   - `AWS_ROLE_ARN`: Output `github_actions_role_arn` from `infrastructure/terraform/environments/dev`
2. **Repository Variables:**
   - `AWS_ECR_ENABLED`: `true`
   - `ENABLE_GITOPS_AUTO_COMMIT`: `true` (optional — commits immutable image tags back to `gitops/environments/dev/kustomization.yaml`)
