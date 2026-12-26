# Deployment Guide (Local, Kind, and AWS)

## 1. Local Development (Docker Compose)
```bash
cp .env.example .env
docker compose up --build
```
Verify health:
```bash
curl http://localhost:4000/api/health
```

## 2. Local Kubernetes Demo (Kind)
```bash
./scripts/local-k8s-demo.sh
```

## 3. AWS Infrastructure Provisioning (Terraform)
> **Warning**: Provisioning AWS resources (EKS, RDS, NAT Gateway, ALB) incurs AWS charges.

1. Bootstrap S3 remote state bucket (edit account ID in `terraform/bootstrap/s3-state.tf` first):
   ```bash
   terraform -chdir=terraform/bootstrap init
   terraform -chdir=terraform/bootstrap apply
   ```
2. Validate and plan staging:
   ```bash
   terraform -chdir=terraform/environments/staging init
   terraform -chdir=terraform/environments/staging validate
   terraform -chdir=terraform/environments/staging plan
   ```
3. Apply staging (only when ready to provision paid AWS resources):
   ```bash
   terraform -chdir=terraform/environments/staging apply
   ```

## 4. AWS Infrastructure Cleanup
To avoid ongoing charges after a demonstration, destroy environments in reverse order:
```bash
kubectl delete -k kubernetes/overlays/staging || true
terraform -chdir=terraform/environments/staging destroy
```
