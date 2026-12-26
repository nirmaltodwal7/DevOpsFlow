# DevOpsFlow Interview Demonstration & Technical Q&A Guide

## Part 1: Three-Minute Live Interview Demonstration Script

> **Goal**: Show real DevOps engineering skills locally in 3 minutes without spending money on AWS.

### 0:00 – 0:45 | Project Overview & Transparency
"Hi, this is **DevOpsFlow**, a production-style Cloud Infrastructure and CI/CD Automation platform I built.
Before we look at the numbers, I want to point out one design choice: in the dashboard, **Live Telemetry** badges show real metrics from my running Node.js backend and PostgreSQL database, while **Simulated Demo** badges clearly mark local AWS and Kubernetes mock data so we never confuse demo data with live cloud billing."

### 0:45 – 1:30 | Architecture, Terraform & Security
*(Open `terraform/environments/staging/main.tf` and `.github/workflows/cd.yml`)*
"On the infrastructure side, I wrote modular Terraform for VPC, IAM, ECR, EKS, RDS, and CloudWatch across `development`, `staging`, and `production` with S3 remote state and locking.
For security, there are zero hardcoded AWS keys. GitHub Actions authenticates using **OIDC**, RDS passwords are managed by **AWS Secrets Manager**, and every Docker image is scanned with **Trivy** before deployment."

### 1:30 – 2:30 | Live Failed Deployment & Automated Rollback Demo
*(Switch to Dashboard at `http://localhost:5173` and click **"Simulate Failed Deploy & Rollback"**)*
"Let me demonstrate how the platform handles a bad release. When I click **Simulate Failed Deploy & Rollback**, the backend records a failed deployment in staging where the Kubernetes readiness probe fails. It automatically creates an incident, triggers a rollback back to the last stable image `sha-9a4f2c1`, and updates Prometheus metrics.
If we check **Deployment History**, **Incident Management**, and **Rollback Management**, we can see the full audit trail—and in CI/CD, this maps directly to `kubectl rollout undo deployment/backend -n staging`."

### 2:30 – 3:00 | Monitoring & Cost Optimization
*(Open **AWS Cost Overview** tab and Grafana at `http://localhost:3001`)*
"Finally, Prometheus scrapes `/metrics` from the Express API, Grafana visualizes latency and error rates, and the Cost Overview tracks how Spot instances, a single NAT Gateway in non-prod, and S3 Gateway Endpoints keep staging around \$318/month. Thank you—I'm happy to dive into any layer!"

---

## Part 2: 30 Technical Interview Questions & Answers

### Terraform & AWS (1–10)
1. **Why did you use modular Terraform instead of one large `main.tf`?**
   Modules (`vpc`, `eks`, `ecr`, `rds`, `iam`, `monitoring`) enforce DRY principles, consistent tagging, and let `development`, `staging`, and `production` share identical architecture with different sizing variables.
2. **How does Terraform remote state locking prevent corruption?**
   Using `backend "s3"` with `use_lockfile = true` (Terraform 1.10+) creates a `.tflock` file in S3 so two engineers or CI jobs cannot run `terraform apply` simultaneously.
3. **Why use GitHub OIDC instead of `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`?**
   OIDC issues short-lived STS tokens scoped to a specific repository and environment via `sts:AssumeRoleWithWebIdentity`, eliminating static credential leaks.
4. **How do you secure database credentials in AWS?**
   `aws_db_instance` sets `manage_master_user_password = true`, storing and rotating the password in AWS Secrets Manager, mounted into pods via IRSA.
5. **How did you reduce NAT Gateway costs?**
   Non-production environments set `single_nat_gateway = true` and attach a free S3 Gateway VPC Endpoint so ECR/S3 traffic never traverses the NAT Gateway.
6. **Why is `endpoint_public_access = false` set on Production EKS?**
   In production, the Kubernetes API server is restricted to private VPC access (reachable via VPN/bastion or private runners) to reduce attack surface.
7. **What is the difference between Spot and On-Demand in your EKS node groups?**
   Dev/staging use `SPOT` (~60% cheaper) for fault-tolerant workloads; production uses `ON_DEMAND` for predictable availability.
8. **Why enable S3 bucket versioning on the Terraform state bucket?**
   Versioning lets us recover a previous state file if a bad apply or manual edit corrupts state.
9. **How do you prevent accidental deletion of the production database?**
   `deletion_protection = true` and `skip_final_snapshot = false` on the production RDS module.
10. **How do you enforce least-privilege IAM for CI/CD?**
    The GitHub deploy role only allows `ecr:*` upload actions on the project's ECR ARNs and `eks:DescribeCluster`, never `AdministratorAccess`.

### Docker & Kubernetes (11–20)
11. **Why use multi-stage Docker builds?**
    They separate build tools (`tsc`, `vite`, devDependencies) from the runtime image, shrinking image size and reducing CVE surface area.
12. **Why run containers as non-root users?**
    Running as UID `1001` (backend) and `101` (`nginx-unprivileged`) with `allowPrivilegeEscalation: false` prevents container breakouts from gaining root on the host.
13. **What is the difference between Liveness, Readiness, and Startup probes?**
    Startup waits for slow initialization; Readiness removes a pod from Service endpoints if `/api/health` fails; Liveness restarts a deadlocked container.
14. **How does `maxUnavailable: 0` with `maxSurge: 1` achieve zero-downtime deployments?**
    Kubernetes starts a new pod and waits for its Readiness probe to pass before terminating any old pod.
15. **What does a PodDisruptionBudget (`minAvailable: 1`) protect against?**
    During node drains or cluster upgrades, Kubernetes guarantees at least 1 replica stays running.
16. **How do NetworkPolicies harden the cluster?**
    `default-deny-ingress` blocks all pod traffic by default; explicit policies only allow frontend->backend on `4000` and Prometheus scraping from `monitoring`.
17. **Why use immutable `sha-<commit>` image tags instead of `:latest`?**
    Immutable tags guarantee exact traceability between a running pod, ECR scan results, and Git history, and make rollbacks deterministic.
18. **How does graceful shutdown work in the backend?**
    `terminationGracePeriodSeconds: 30` + a `preStop` sleep + Node `SIGTERM` handler close HTTP connections and the PostgreSQL pool cleanly before exit.
19. **Why use Kustomize overlays (`staging`, `production`)?**
    Overlays reuse the exact same `base/` manifests while patching environment-specific namespaces, replica counts, and ConfigMaps without duplicating YAML.
20. **How does HorizontalPodAutoscaler (HPA) work?**
    It scales backend pods between 2 and 8 replicas when average CPU exceeds 70% or memory exceeds 80%.

### CI/CD, Rollbacks, Monitoring & Security (21–30)
21. **How does Concurrency control in GitHub Actions prevent race conditions?**
    `concurrency: group: cd-${{ github.ref }}` with `cancel-in-progress: false` queues deployments instead of running two conflicting rollouts at once.
22. **When does Trivy fail the CI pipeline?**
    `ci.yml` sets `exit-code: "1"` on `CRITICAL,HIGH` vulnerabilities with `ignore-unfixed: true`, blocking vulnerable images from reaching ECR.
23. **How are production deployments gated?**
    `deploy-production` targets the `production` GitHub Environment, which enforces required manual reviewers before running.
24. **How does automated rollback work in `cd.yml`?**
    If `kubectl rollout status` times out or `./scripts/smoke-test.sh` fails, the job runs `kubectl rollout undo` immediately.
25. **Why shouldn't automated rollbacks reverse destructive DB migrations?**
    Dropping a column or table during rollback causes irreversible data loss; instead, migrations must be backward-compatible (expand-and-contract).
26. **How does Prometheus collect metrics from the backend?**
    `prom-client` exposes `/metrics` in OpenMetrics format, and Prometheus scrapes `backend:4000/metrics` every 15 seconds.
27. **Which Golden Signals do your Grafana & Alert rules track?**
    Latency (`devopsflow_http_request_duration_seconds` p95), Traffic (`devopsflow_http_requests_total`), Errors (`devopsflow_http_errors_total` > 5%), and Saturation (CPU/Memory).
28. **How do you prevent API abuse on the Express backend?**
    `helmet` sets secure headers, `express-rate-limit` throttles excessive requests, and `zod` validates all JSON payloads.
29. **How do you handle local development without AWS?**
    `docker compose up --build` starts Postgres, Backend, Frontend, Prometheus, and Grafana locally, and the backend also supports an in-memory fallback for Jest/Supertest.
30. **What would you check first if `/api/health` returns 503 in production?**
    Check pod events (`kubectl describe pod`), structured CloudWatch/container logs for DB connection errors, and RDS security group / Secrets Manager sync status.
