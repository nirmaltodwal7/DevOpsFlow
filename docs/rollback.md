# Rollback & Disaster Recovery Strategy

## Automated Rollback
In `.github/workflows/cd.yml`, every deployment runs:
1. `kubectl rollout status deployment/backend -n <env> --timeout=180s`
2. `./scripts/smoke-test.sh`

If either step fails, the pipeline immediately executes `kubectl rollout undo deployment/backend -n <env>` and exits non-zero.

## Manual Rollback
- **Via GitHub Actions**: Run `.github/workflows/rollback.yml` (`workflow_dispatch`) and choose `staging` or `production`, `backend` or `frontend`, and an optional revision.
- **Via CLI**:
  ```bash
  kubectl rollout history deployment/backend -n staging
  kubectl rollout undo deployment/backend -n staging
  kubectl rollout status deployment/backend -n staging
  ```

## Database Migration Safety
- All schema migrations must be **backward-compatible** (expand-and-contract pattern: add nullable columns or new tables first; never drop columns in the same release as code changes).
- Automated rollbacks **never** reverse destructive database migrations automatically to prevent data loss.
