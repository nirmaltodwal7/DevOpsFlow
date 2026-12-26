# ADR 002: Backward-Compatible Database Migrations

## Status
Accepted

## Context
Automated Kubernetes rollbacks (`kubectl rollout undo`) revert application container images to the previous revision. If a deployment also ran a destructive database migration (e.g., `DROP COLUMN`), the older application version would crash or lose data.

## Decision
All PostgreSQL schema changes must follow the **expand-and-contract** pattern (additive, nullable columns or new tables first; destructive cleanup only in a subsequent release after rollback windows close). Automated rollbacks never reverse database migrations.

## Consequences
- Application rollbacks remain safe, fast, and lossless.
