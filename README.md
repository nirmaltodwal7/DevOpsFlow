# DevOpsFlow – Cloud Infrastructure & CI/CD Automation Platform

**DevOpsFlow** is a production-style DevOps reference platform that demonstrates end-to-end cloud infrastructure automation, containerized microservices, Kubernetes orchestration, GitHub Actions CI/CD with OIDC, Prometheus & Grafana observability, automated deployment rollbacks, DevSecOps scanning, and AWS cost optimization.

It also includes a **zero-cost Local Demonstration Mode** so you can run, test, and present the entire platform locally during technical interviews without an AWS account.

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [CI/CD Pipeline Flow](#2-cicd-pipeline-flow)
3. [Technology Stack](#3-technology-stack)
4. [Complete Project Structure & File-by-File Explanation](#4-complete-project-structure--file-by-file-explanation)
   - [Root Configuration Files](#root-configuration-files)
   - [Backend (`backend/`)](#backend-backend)
   - [Frontend (`frontend/`)](#frontend-frontend)
   - [Docker & Local Stack](#docker--local-stack)
   - [Kubernetes & Kustomize (`kubernetes/`)](#kubernetes--kustomize-kubernetes)
   - [Terraform Infrastructure (`terraform/`)](#terraform-infrastructure-terraform)
   - [GitHub Actions CI/CD (`.github/workflows/`)](#github-actions-cicd-githubworkflows)
   - [Monitoring & Alerting (`monitoring/`)](#monitoring--alerting-monitoring)
   - [Helper Scripts (`scripts/`)](#helper-scripts-scripts)
   - [Documentation, ADRs & Runbooks (`docs/`)](#documentation-adrs--runbooks-docs)
5. [Running the Project Locally](#5-running-the-project-locally)
6. [Deploying to AWS](#6-deploying-to-aws)
7. [Testing & Verification](#7-testing--verification)
8. [AWS Cleanup Instructions](#8-aws-cleanup-instructions)

---

## 1. System Architecture

```mermaid
flowchart LR
  Dev["Developer / GitHub PR"] --> GHA["GitHub Actions CI/CD (OIDC)"]
  GHA --> Trivy["Trivy Vulnerability Scan"]
  GHA --> ECR["Amazon ECR (Immutable SHA Tags)"]
  ECR --> EKS["Amazon EKS (Staging & Production)"]
  ALB["Application Load Balancer (HTTPS)"] --> FE["Frontend (React + Unprivileged Nginx)"]
  FE --> BE["Backend API (Node.js + Express)"]
  BE --> RDS["Amazon RDS (PostgreSQL 16)"]
  BE --> SM["AWS Secrets Manager"]
  Prom["Prometheus"] --> BE
  Grafana["Grafana Dashboards"] --> Prom
  BE --> CW["Amazon CloudWatch Logs"]
```

---

## 2. CI/CD Pipeline Flow

```mermaid
flowchart TD
  PR["Pull Request / Push"] --> CI["CI: Lint, Jest/Supertest, Typecheck, Vite Build, Trivy"]
  CI -->|Pass| OIDC["AWS Auth via GitHub OIDC (No Static Keys)"]
  OIDC --> PushECR["Push sha-COMMIT Images to Amazon ECR"]
  PushECR --> Staging["Deploy to Staging EKS Namespace"]
  Staging --> Smoke["Run Automated Smoke & Health Checks"]
  Smoke -->|Fail| AutoRB["Automatic Rollback (kubectl rollout undo)"]
  Smoke -->|Pass| Gate["Manual Approval Gate (GitHub Environment)"]
  Gate --> Prod["Deploy Same Validated Image to Production EKS"]
  Prod -->|Verify Fail| ProdRB["Automatic Production Rollback"]
```

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, custom SVG Sparklines |
| **Backend** | Node.js 20, Express.js, `pg` (PostgreSQL), `zod`, `helmet`, `cors`, `express-rate-limit`, `winston`, `prom-client` |
| **Database** | PostgreSQL 16 (Docker Compose locally, Amazon RDS `gp3` in AWS) + automatic in-memory demo fallback |
| **Testing** | Jest, Supertest, TypeScript (`tsc --noEmit`) |
| **Containers** | Multi-stage Docker builds, Alpine Linux, non-root users, Docker Compose |
| **Orchestration** | Kubernetes, Kustomize (`base` + `staging` / `production` overlays), Amazon EKS |
| **IaC** | Terraform (`>= 1.10.0`) with S3 remote state and native S3 locking (`use_lockfile = true`) |
| **CI/CD & Security** | GitHub Actions, GitHub OIDC, Trivy, Gitleaks, `npm audit`, AWS Secrets Manager |
| **Observability** | Prometheus, Grafana, Amazon CloudWatch Logs |

---

## 4. Complete Project Structure & File-by-File Explanation

### Root Configuration Files

- **`.env.example`** — Template containing all environment variables (ports, PostgreSQL connection, demo mode flags, AWS region/EKS/ECR placeholders). Contains placeholder values only—never real secrets.
- **`.gitignore`** — Excludes `node_modules/`, `dist/`, `.env` files, Terraform `.terraform/` & `*.tfstate` files, private keys, and logs from Git.
- **`docker-compose.yml`** — Orchestrates 5 local services (`postgres`, `backend`, `frontend`, `prometheus`, `grafana`) with health checks so the entire stack starts with `docker compose up --build`.
- **`LICENSE`** — MIT License.
- **`README.md`** — This complete project guide.

---

### Backend (`backend/`)

The backend provides REST APIs, Prometheus metrics, structured logging, database persistence, and security middleware.

- **`backend/package.json`** — Defines dependencies (`express`, `pg`, `helmet`, `cors`, `express-rate-limit`, `prom-client`, `winston`, `zod`) and scripts (`start`, `dev`, `test`, `lint`).
- **`backend/Dockerfile`** — Multi-stage production Dockerfile using `node:20-alpine`, runs as non-root user `appuser` (UID `1001`), and includes a `HEALTHCHECK` against `/api/health`.
- **`backend/.dockerignore`** — Prevents copying `node_modules`, tests, and `.env` files into the Docker build context.
- **`backend/src/server.js`** — Application entrypoint. Loads `.env`, verifies secret sources, initializes PostgreSQL (or falls back to in-memory demo mode), starts the Express HTTP server, and handles `SIGTERM`/`SIGINT` for graceful Kubernetes shutdown.
- **`backend/src/app.js`** — Configures the Express app with `helmet` security headers, `cors`, API rate limiting (`express-rate-limit`), JSON body parsing, observability middleware, Prometheus `/metrics` endpoint, `/api` router, and 404/error handlers.
- **`backend/src/config/env.js`** — Centralizes environment configuration and includes `verifySecretsSource()` for AWS Secrets Manager integration in staging/production.
- **`backend/src/config/logger.js`** — Configures `winston` to emit structured JSON logs suitable for Amazon CloudWatch Logs.
- **`backend/src/config/metrics.js`** — Configures `prom-client` metrics:
  - Default Node.js process metrics (`devopsflow_` prefix)
  - `devopsflow_http_requests_total` (Counter)
  - `devopsflow_http_errors_total` (Counter)
  - `devopsflow_http_request_duration_seconds` (Histogram)
  - `devopsflow_deployments_total` & `devopsflow_rollbacks_total` (Counters)
- **`backend/src/middleware/security.js`** — Contains:
  - `observabilityMiddleware`: Measures request latency and records Prometheus metrics + structured logs.
  - `validateBody`: Validates incoming JSON payloads using `zod` schemas.
  - `requireAdminInNonDemo`: Enforces `x-api-token` authentication on mutating routes when `DEMO_MODE=false`.
  - `errorHandler`: Returns safe JSON error responses without leaking stack traces in production.
- **`backend/src/db/init.sql`** — Idempotent PostgreSQL schema creating `deployments`, `incidents`, and `rollbacks` tables.
- **`backend/src/db/store.js`** — Data access layer. Connects to PostgreSQL when `DATABASE_URL` is reachable and seeds initial demo rows if empty; seamlessly falls back to an in-memory store when PostgreSQL is not running (e.g., during local unit tests or standalone Node execution).
- **`backend/src/routes/api.js`** — Implements all REST endpoints:
  - `GET /api/health` — Live server & database health check.
  - `GET /api/metrics` — Returns **Live Telemetry** (`liveRuntime`: uptime, memory RSS/heap, request count, avg latency, error rate) clearly separated from **Simulated Demo** cluster metrics (`simulatedCluster`).
  - `GET /api/deployments` & `POST /api/deployments` — List and record deployments.
  - `GET /api/pipelines` — Returns simulated GitHub Actions pipeline runs and stage timings.
  - `GET /api/infrastructure` — Returns simulated AWS VPC, EKS, RDS, ALB, ECR resources and Kubernetes pod status.
  - `GET /api/incidents`, `POST /api/incidents`, `PATCH /api/incidents/:id/resolve` — Incident lifecycle management.
  - `GET /api/rollbacks`, `POST /api/rollbacks` — Rollback history and manual rollback recording.
  - `POST /api/demo/simulate-failure` — **Interview Demo Mode** endpoint that simulates a failed staging deployment, logs an incident, and triggers an automated rollback.
  - `GET /api/costs` — Estimated monthly AWS cost breakdown and optimization recommendations.
  - `GET /api/logs` — Sample CloudWatch-formatted structured logs.
  - `GET /api/docs` — OpenAPI 3.0 JSON specification.
- **`backend/tests/api.test.js`** — Jest + Supertest integration test suite covering health, metrics transparency, Prometheus `/metrics`, validation, deployments, incidents, rollbacks, failure simulation, and 404 handling.

---

### Frontend (`frontend/`)

A dark-themed, responsive React + TypeScript + Tailwind CSS monitoring dashboard with animations and clear telemetry badges.

- **`frontend/package.json`** — Defines React 18, TypeScript, Vite, Tailwind CSS, and `lucide-react` icons.
- **`frontend/tsconfig.json`** & **`frontend/src/vite-env.d.ts`** — Strict TypeScript configuration and Vite client type declarations.
- **`frontend/tailwind.config.js`** & **`frontend/postcss.config.js`** — Tailwind CSS configuration.
- **`frontend/vite.config.ts`** — Vite dev server config with `/api` and `/metrics` proxy to `http://localhost:4000`.
- **`frontend/Dockerfile`** & **`frontend/nginx.conf`** — Multi-stage build compiling the React app with `node:20-alpine` and serving it via unprivileged Nginx (`nginxinc/nginx-unprivileged:1.27-alpine`, port `8080`) with security headers and `/api` reverse proxying.
- **`frontend/src/index.css`** — Dark radial-gradient backdrop, custom scrollbars, and keyframe animations (`fadeInSlide`, `toastSlideIn`, `barGrow`).
- **`frontend/src/types.ts`** — TypeScript interfaces for all API responses and dashboard pages.
- **`frontend/src/api/client.ts`** — Typed `fetch` wrapper for all backend endpoints.
- **`frontend/src/components/Badge.tsx`** — `StatusBadge` (with animated pulsing dots for `healthy`/`running`) and `SourceTag` (**Live Telemetry** vs **Simulated Demo** badges).
- **`frontend/src/components/Sparkline.tsx`** — Lightweight SVG area sparkline chart component for API latency, CPU, and memory trends.
- **`frontend/src/App.tsx`** — Main dashboard shell with responsive sidebar, live header status, **Simulate Failed Deploy & Rollback** action, toast notification stack, and all 12 views:
  1. **Overview Dashboard** (all 9 key metrics + sparklines + recent deployments & pipelines)
  2. **Infrastructure** (VPC, EKS, RDS, ALB, ECR cards)
  3. **CI/CD Pipelines** (stage-by-stage GitHub Actions runs)
  4. **Deployment History** (filterable by `all` / `production` / `staging` / `failed`)
  5. **Kubernetes Cluster** (pod table with namespace, restarts, CPU/memory, node)
  6. **Container Health** (probe & non-root security status per pod)
  7. **Application Logs** (searchable & level-filterable JSON log stream)
  8. **Resource Utilization** (CPU/memory trend sparklines & animated progress bars)
  9. **AWS Cost Overview** (estimated monthly breakdown & savings)
  10. **Incident Management** (with live **Mark Resolved** workflow)
  11. **Rollback Management** (CLI `kubectl rollout undo` reference + manual rollback trigger)
  12. **Environment Settings** (runtime environment & DevSecOps posture)

---

### Kubernetes & Kustomize (`kubernetes/`)

Production-style manifests structured with Kustomize base + environment overlays.

- **`kubernetes/base/kustomization.yaml`** — Ties together all base Kubernetes resources.
- **`kubernetes/base/configmap.yaml`** — Non-sensitive runtime configuration (`PORT`, `LOG_LEVEL`, rate limits).
- **`kubernetes/base/secret-ref.yaml`** — Secret reference template (populated via AWS Secrets Manager / External Secrets in AWS; never stores real secrets in Git).
- **`kubernetes/base/rbac.yaml`** — `ServiceAccount` (`devopsflow-sa` with IRSA annotation), least-privilege `Role` (`devopsflow-pod-reader`), and `RoleBinding`.
- **`kubernetes/base/backend-deployment.yaml`** & **`frontend-deployment.yaml`** — Deployments with `RollingUpdate` (`maxSurge: 1`, `maxUnavailable: 0`), non-root `securityContext`, dropped capabilities, CPU/memory requests & limits, `startupProbe`, `readinessProbe`, `livenessProbe`, and graceful shutdown (`preStop` + `terminationGracePeriodSeconds`).
- **`kubernetes/base/services.yaml`** — `ClusterIP` Services for `backend` (`4000`) and `frontend` (`80 -> 8080`).
- **`kubernetes/base/ingress.yaml`** — AWS ALB Ingress with HTTPS/TLS 1.3 redirect and path-based routing (`/api` -> backend, `/` -> frontend).
- **`kubernetes/base/hpa.yaml`** — `HorizontalPodAutoscaler` scaling `backend` (2–8 replicas at 70% CPU / 80% memory) and `frontend` (2–6 replicas at 75% CPU).
- **`kubernetes/base/pdb.yaml`** — `PodDisruptionBudget` (`minAvailable: 1`) for high availability during node maintenance.
- **`kubernetes/base/network-policy.yaml`** — `default-deny-ingress` baseline + explicit allow rules for frontend->backend, monitoring->backend, and ingress->frontend.
- **`kubernetes/overlays/staging/`** — `staging` Namespace and Kustomize overlay (`DEMO_MODE=true`, `LOG_LEVEL=debug`).
- **`kubernetes/overlays/production/`** — `production` Namespace, Kustomize overlay (`DEMO_MODE=false`, `LOG_LEVEL=info`), and `replicas-patch.yaml` (3 replicas).

---

### Terraform Infrastructure (`terraform/`)

Modular AWS Infrastructure as Code separated into reusable modules and isolated environments.

- **`terraform/bootstrap/s3-state.tf`** — One-time bootstrap creating the S3 remote state bucket with versioning, AES256 encryption, and public access blocking.
- **`terraform/modules/vpc/`** — VPC, public/private subnets across 2 AZs, Internet Gateway, configurable NAT Gateway (`single_nat_gateway` for cost savings in non-prod), route tables, and a free S3 Gateway VPC Endpoint.
- **`terraform/modules/iam/`** — EKS cluster & node IAM roles, GitHub OIDC provider, and a least-privilege GitHub Actions deploy role (`ecr:*` + `eks:DescribeCluster`).
- **`terraform/modules/ecr/`** — Immutable ECR repositories (`devopsflow/backend`, `devopsflow/frontend`) with `scan_on_push = true`, AES256 encryption, and lifecycle cleanup policies.
- **`terraform/modules/eks/`** — EKS cluster (v1.31) with control plane logging (`api`, `audit`, `authenticator`), security group, and managed node group supporting `SPOT` or `ON_DEMAND`.
- **`terraform/modules/rds/`** — Encrypted PostgreSQL 16.4 RDS instance in private subnets with security group restricted to EKS, using `manage_master_user_password = true` (AWS Secrets Manager).
- **`terraform/modules/monitoring/`** — CloudWatch Log Group, ALB HTTPS security group, and AWS Budgets monthly cost alert (80% threshold).
- **`terraform/environments/development/`**, **`staging/`**, **`production/`** — Environment compositions using separate S3 state keys and `use_lockfile = true`. Production enforces `ON_DEMAND` nodes, multi-NAT, `endpoint_public_access = false`, Multi-AZ RDS, and `deletion_protection = true`.

---

### GitHub Actions CI/CD (`.github/workflows/`)

- **`ci.yml`** — Runs on PRs and pushes: backend lint/tests/`npm audit`, frontend typecheck/build/`npm audit`, Docker builds, and Trivy image scans (fails on `CRITICAL`/`HIGH`).
- **`cd.yml`** — Runs on `main`: authenticates via GitHub OIDC, pushes `sha-<commit>` images to ECR, deploys to `staging`, runs smoke tests (with automatic `kubectl rollout undo` on failure), waits for manual approval on the `production` GitHub Environment, and deploys the exact same validated image to production.
- **`terraform.yml`** — Validates `terraform fmt -check` and `terraform validate` across all environments, runs `terraform plan` on staging, and gates production `apply` behind manual dispatch + `production` environment approval.
- **`security.yml`** — Runs Gitleaks secret scanning and Trivy filesystem/IaC misconfiguration scans on PRs and weekly schedules.
- **`rollback.yml`** — Manual `workflow_dispatch` rollback workflow supporting `staging` or `production`, `backend` or `frontend`, and optional target revision.

---

### Monitoring & Alerting (`monitoring/`)

- **`monitoring/prometheus/prometheus.yml`** — Scrapes Prometheus self-metrics and `devopsflow-backend` at `backend:4000/metrics` every 15s.
- **`monitoring/prometheus/alert-rules.yml`** — Alerts for backend downtime, high HTTP error rate (`>5%`), high p95 API latency (`>500ms`), high memory/CPU usage, and Kubernetes pod crash loops.
- **`monitoring/grafana/provisioning/`** — Auto-provisions the Prometheus datasource and dashboards folder on container startup.
- **`monitoring/grafana/dashboards/devopsflow-overview.json`** — Pre-built Grafana dashboard visualizing availability, HTTP request rate, p95 latency, and resident memory.

---

### Helper Scripts (`scripts/`)

- **`scripts/smoke-test.sh`** — Verifies `/api/health`, `/api/metrics`, and `/api/deployments` after a deployment.
- **`scripts/local-k8s-demo.sh`** — Automates spinning up a local Kind Kubernetes cluster, building/loading Docker images, and applying `kubernetes/overlays/staging`.

---

### Documentation, ADRs & Runbooks (`docs/`)

- **`docs/architecture.md`** — System design principles and component responsibilities.
- **`docs/deployment.md`** — Step-by-step instructions for Docker Compose, Kind, Terraform, and AWS cleanup.
- **`docs/rollback.md`** — Automated and manual rollback procedures + database migration safety rules.
- **`docs/security.md`** — Summary of DevSecOps controls across CI/CD, containers, Kubernetes, and AWS.
- **`docs/cost-optimization.md`** — Estimated monthly AWS cost breakdown and cost-saving strategies.
- **`docs/interview-guide.md`** — A **3-minute live interview demonstration script** in simple English + **30 technical interview questions and answers**.
- **`docs/adr/001-oidc-and-secrets-manager.md`** — Architecture Decision Record for passwordless OIDC and Secrets Manager.
- **`docs/adr/002-backward-compatible-migrations.md`** — ADR for expand-and-contract DB migrations.
- **`docs/runbooks/deployment-failure-runbook.md`** — Step-by-step triage and rollback runbook.
- **`docs/runbooks/eod-handoff-template.md`** — Shift handoff checklist template.

---

## 5. Running the Project Locally

### Option A: Full Stack with Docker Compose (Recommended)
```bash
cp .env.example .env
docker compose up --build
```
- **Dashboard**: http://localhost:5173
- **Backend API**: http://localhost:4000/api/health
- **Prometheus**: http://localhost:9090
- **Grafana**: http://localhost:3001

### Option B: Without Docker (Node.js Only)
```bash
# Terminal 1 - Backend (runs with in-memory demo fallback)
cd backend
npm install
node src/server.js

# Terminal 2 - Frontend
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 in your browser.

---

## 6. Deploying to AWS

> **Note**: Provisioning EKS, RDS, NAT Gateways, and ALBs incurs AWS charges.

1. Update the S3 state bucket name in `terraform/bootstrap/s3-state.tf` and `terraform/environments/*/main.tf`.
2. Bootstrap remote state:
   ```bash
   terraform -chdir=terraform/bootstrap init
   terraform -chdir=terraform/bootstrap apply
   ```
3. Plan and apply `staging`:
   ```bash
   terraform -chdir=terraform/environments/staging init
   terraform -chdir=terraform/environments/staging plan
   terraform -chdir=terraform/environments/staging apply
   ```
4. Configure GitHub Environments (`staging`, `production`) and OIDC role ARNs (`AWS_STAGING_DEPLOY_ROLE_ARN`, `AWS_PROD_DEPLOY_ROLE_ARN`) in GitHub repository secrets.

---

## 7. Testing & Verification

```bash
# Backend syntax check + Jest & Supertest suite
cd backend
npm run lint
npm test

# Frontend TypeScript check + production build
cd frontend
npm run lint
npm run build
```

---

## 8. AWS Cleanup Instructions

To stop all AWS charges after testing or demonstration:
```bash
kubectl delete -k kubernetes/overlays/staging || true
terraform -chdir=terraform/environments/staging destroy
```
