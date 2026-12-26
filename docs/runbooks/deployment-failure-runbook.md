# Incident Runbook: Deployment Failure & Rollback

## Trigger
- Alert: `DevOpsFlowBackendDown` or `HighHttpErrorRate` (>5% 5xx)
- Or CI/CD `kubectl rollout status` failure

## Triage Steps
1. Check rollout status:
   `kubectl rollout status deployment/backend -n <env>`
2. Inspect failing pod logs & events:
   `kubectl get pods -n <env>`
   `kubectl describe pod <pod-name> -n <env>`
   `kubectl logs <pod-name> -n <env> --previous`
3. Verify `/api/health` and database connectivity.

## Mitigation (Rollback)
If the new revision is unhealthy:
```bash
kubectl rollout undo deployment/backend -n <env>
kubectl rollout status deployment/backend -n <env> --timeout=180s
```
Record the rollback and root cause in the DevOpsFlow Incident & Rollback dashboard.
