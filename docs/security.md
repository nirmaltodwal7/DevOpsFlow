# Security & DevSecOps Implementation

| Layer | Control Implemented |
| :--- | :--- |
| **CI/CD Auth** | GitHub OIDC (`aws-actions/configure-aws-credentials@v4`) — zero long-lived IAM keys |
| **Secrets** | `.env.example` placeholders only; AWS Secrets Manager (`manage_master_user_password = true`) in RDS |
| **Containers** | Multi-stage Alpine builds, non-root UIDs (`1001` backend, `101` frontend), `allowPrivilegeEscalation: false` |
| **Scanning** | Trivy container & IaC scanning (`ci.yml`, `security.yml`), Gitleaks secret scanning, `npm audit` |
| **Kubernetes** | Default-deny `NetworkPolicy`, explicit ingress allow-lists, least-privilege `Role`/`RoleBinding` |
| **API** | `helmet` security headers, `express-rate-limit`, `zod` input validation, token auth when `DEMO_MODE=false` |
| **Network** | Private subnets for EKS nodes and RDS; ALB terminates HTTPS (TLS 1.3) |
