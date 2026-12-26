# ADR 001: GitHub Actions OIDC and AWS Secrets Manager

## Status
Accepted

## Context
Storing long-lived AWS IAM access keys (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) in GitHub Secrets and database passwords in Kubernetes manifests creates credential-leakage and rotation risks.

## Decision
1. Authenticate GitHub Actions to AWS using OpenID Connect (`aws-actions/configure-aws-credentials@v4`) with short-lived STS tokens.
2. Manage RDS PostgreSQL credentials via `manage_master_user_password = true` in AWS Secrets Manager and inject them into EKS pods using IRSA.

## Consequences
- Zero static AWS credentials in GitHub or Kubernetes YAML.
- Automatic secret rotation is supported without redeploying application code.
