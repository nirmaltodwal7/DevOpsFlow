# System & Infrastructure Architecture

## Design Principles
1. **Environment Isolation**: Separate Terraform state keys, VPC CIDRs (`10.10.0.0/16` dev, `10.20.0.0/16` staging, `10.30.0.0/16` prod), and Kubernetes namespaces (`staging`, `production`).
2. **Immutable Artifacts**: Every container image is tagged with `sha-<git_commit>` and pushed to Amazon ECR with `IMMUTABLE` tag mutability.
3. **Zero Static Credentials**: GitHub Actions authenticates to AWS via OIDC (`sts:AssumeRoleWithWebIdentity`). RDS master passwords are managed by AWS Secrets Manager.
4. **High Availability**: Production EKS spans multiple Availability Zones with PodDisruptionBudgets (`minAvailable: 1`), HorizontalPodAutoscaler, and zero-downtime `RollingUpdate` (`maxUnavailable: 0`).

## Component Responsibilities
- **Frontend (`frontend/`)**: React 18 + TypeScript + Tailwind CSS served by unprivileged Nginx (`port 8080`). Proxies `/api` and `/metrics` to the backend service.
- **Backend (`backend/`)**: Express.js REST API (`port 4000`) with Helmet, CORS, rate limiting, Zod validation, Winston JSON logging, and Prometheus `/metrics`.
- **Database**: PostgreSQL 16 (Docker Compose locally, Amazon RDS `gp3` encrypted in AWS) with automatic in-memory fallback for zero-dependency testing.
