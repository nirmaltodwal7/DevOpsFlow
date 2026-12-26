const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const logger = require('../config/logger');
const { getConfig } = require('../config/env');

let pool = null;
let dbConnected = false;

// Clearly labeled simulated demonstration dataset (never presented as live AWS telemetry)
const simulatedState = {
  deployments: [
    {
      id: 1,
      revision: 12,
      service_name: 'devopsflow-backend',
      environment: 'production',
      image_tag: 'sha-9a4f2c1',
      commit_sha: '9a4f2c1e8b3d4a5c6f7e8a9b0c1d2e3f4a5b6c7d',
      status: 'succeeded',
      triggered_by: 'github-actions[oidc]',
      duration_seconds: 142,
      notes: 'Manual approval granted after staging smoke tests passed.',
      created_at: new Date(Date.now() - 3600 * 1000 * 6).toISOString(),
    },
    {
      id: 2,
      revision: 13,
      service_name: 'devopsflow-frontend',
      environment: 'production',
      image_tag: 'sha-9a4f2c1',
      commit_sha: '9a4f2c1e8b3d4a5c6f7e8a9b0c1d2e3f4a5b6c7d',
      status: 'succeeded',
      triggered_by: 'github-actions[oidc]',
      duration_seconds: 98,
      notes: 'Static SPA bundle deployed with immutable SHA tag.',
      created_at: new Date(Date.now() - 3600 * 1000 * 5.8).toISOString(),
    },
    {
      id: 3,
      revision: 19,
      service_name: 'devopsflow-backend',
      environment: 'staging',
      image_tag: 'sha-b72d91e',
      commit_sha: 'b72d91e04c2a8f1b3d5e7a9c1b3d5e7f9a1b3c5d',
      status: 'failed',
      triggered_by: 'github-actions[oidc]',
      duration_seconds: 64,
      notes: 'Readiness probe failed on /api/health; auto-rollback triggered.',
      created_at: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
    },
    {
      id: 4,
      revision: 20,
      service_name: 'devopsflow-backend',
      environment: 'staging',
      image_tag: 'sha-9a4f2c1',
      commit_sha: '9a4f2c1e8b3d4a5c6f7e8a9b0c1d2e3f4a5b6c7d',
      status: 'succeeded',
      triggered_by: 'auto-rollback-controller',
      duration_seconds: 38,
      notes: 'Rolled back to last known stable revision 18.',
      created_at: new Date(Date.now() - 3600 * 1000 * 1.9).toISOString(),
    },
  ],
  pipelines: [
    {
      id: 'run-1042',
      workflow: 'CD Pipeline (Staging -> Production)',
      branch: 'main',
      commit_sha: '9a4f2c1',
      status: 'succeeded',
      duration_seconds: 412,
      triggered_at: new Date(Date.now() - 3600 * 1000 * 6).toISOString(),
      stages: [
        { name: 'Lint & Unit Tests', status: 'succeeded', duration: '48s' },
        { name: 'Build & Trivy Scan', status: 'succeeded', duration: '112s' },
        { name: 'Deploy Staging (EKS)', status: 'succeeded', duration: '94s' },
        { name: 'Smoke & Health Checks', status: 'succeeded', duration: '35s' },
        { name: 'Prod Approval & Deploy', status: 'succeeded', duration: '123s' },
      ],
    },
    {
      id: 'run-1043',
      workflow: 'CI Validation (PR #84)',
      branch: 'feat/hpa-tuning',
      commit_sha: 'c41e80a',
      status: 'running',
      duration_seconds: 85,
      triggered_at: new Date(Date.now() - 120 * 1000).toISOString(),
      stages: [
        { name: 'Lint & Typecheck', status: 'succeeded', duration: '24s' },
        { name: 'Jest + Supertest', status: 'succeeded', duration: '39s' },
        { name: 'Docker Build & Trivy', status: 'running', duration: '22s' },
        { name: 'Terraform Validate', status: 'pending', duration: '-' },
      ],
    },
    {
      id: 'run-1041',
      workflow: 'CD Pipeline (Staging)',
      branch: 'main',
      commit_sha: 'b72d91e',
      status: 'rolled_back',
      duration_seconds: 195,
      triggered_at: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
      stages: [
        { name: 'Lint & Unit Tests', status: 'succeeded', duration: '42s' },
        { name: 'Build & Trivy Scan', status: 'succeeded', duration: '91s' },
        { name: 'Deploy Staging (EKS)', status: 'failed', duration: '44s' },
        { name: 'Auto-Rollback & Verify', status: 'succeeded', duration: '18s' },
      ],
    },
  ],
  incidents: [
    {
      id: 1,
      title: 'Staging backend readiness probe timeout on sha-b72d91e',
      severity: 'high',
      environment: 'staging',
      service_name: 'devopsflow-backend',
      status: 'resolved',
      root_cause: 'Simulated misconfigured DB connection pool timeout; mitigated by automated Kubernetes rollback.',
      created_at: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
      resolved_at: new Date(Date.now() - 3600 * 1000 * 1.9).toISOString(),
    },
    {
      id: 2,
      title: 'Elevated p95 API latency on staging ingress',
      severity: 'medium',
      environment: 'staging',
      service_name: 'devopsflow-backend',
      status: 'monitoring',
      root_cause: 'HPA scaled pods from 2 to 4 during load test burst.',
      created_at: new Date(Date.now() - 3600 * 1000 * 0.8).toISOString(),
      resolved_at: null,
    },
  ],
  rollbacks: [
    {
      id: 1,
      environment: 'staging',
      service_name: 'devopsflow-backend',
      from_version: 'sha-b72d91e',
      to_version: 'sha-9a4f2c1',
      from_revision: 19,
      to_revision: 18,
      trigger_type: 'automated',
      reason: 'Kubernetes rollout status timed out; readiness probe returned 503.',
      status: 'completed',
      created_at: new Date(Date.now() - 3600 * 1000 * 1.9).toISOString(),
    },
  ],
};

async function initDatabase() {
  const cfg = getConfig();
  if (!cfg.databaseUrl) {
    logger.info('DATABASE_URL not set; running with in-memory demonstration store');
    dbConnected = false;
    return false;
  }

  try {
    pool = new Pool({
      connectionString: cfg.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 3000,
    });
    await pool.query('SELECT 1');
    const initSql = fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8');
    await pool.query(initSql);

    // Seed initial rows only if tables are empty
    const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM deployments');
    if (rows[0].count === 0) {
      for (const d of simulatedState.deployments) {
        await pool.query(
          `INSERT INTO deployments (revision, service_name, environment, image_tag, commit_sha, status, triggered_by, duration_seconds, notes, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [d.revision, d.service_name, d.environment, d.image_tag, d.commit_sha, d.status, d.triggered_by, d.duration_seconds, d.notes, d.created_at]
        );
      }
      for (const inc of simulatedState.incidents) {
        await pool.query(
          `INSERT INTO incidents (title, severity, environment, service_name, status, root_cause, created_at, resolved_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [inc.title, inc.severity, inc.environment, inc.service_name, inc.status, inc.root_cause, inc.created_at, inc.resolved_at]
        );
      }
      for (const rb of simulatedState.rollbacks) {
        await pool.query(
          `INSERT INTO rollbacks (environment, service_name, from_version, to_version, from_revision, to_revision, trigger_type, reason, status, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [rb.environment, rb.service_name, rb.from_version, rb.to_version, rb.from_revision, rb.to_revision, rb.trigger_type, rb.reason, rb.status, rb.created_at]
        );
      }
    }

    dbConnected = true;
    logger.info('Connected to PostgreSQL and verified schema');
    return true;
  } catch (err) {
    logger.warn('PostgreSQL unavailable; falling back to in-memory demonstration store', {
      error: err.message,
    });
    dbConnected = false;
    pool = null;
    return false;
  }
}

async function closeDatabase() {
  if (pool) {
    await pool.end();
    pool = null;
    dbConnected = false;
  }
}

function isDbConnected() {
  return dbConnected;
}

async function getDeployments() {
  if (dbConnected && pool) {
    const { rows } = await pool.query('SELECT * FROM deployments ORDER BY created_at DESC LIMIT 50');
    return { items: rows, dataSource: 'postgresql' };
  }
  return {
    items: [...simulatedState.deployments].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    dataSource: 'simulated_memory',
  };
}

async function createDeployment(payload) {
  const newItem = {
    id: simulatedState.deployments.length + 1,
    revision: payload.revision || simulatedState.deployments.length + 15,
    service_name: payload.service_name,
    environment: payload.environment,
    image_tag: payload.image_tag,
    commit_sha: payload.commit_sha,
    status: payload.status || 'succeeded',
    triggered_by: payload.triggered_by || 'manual-demo-trigger',
    duration_seconds: payload.duration_seconds || 45,
    notes: payload.notes || '',
    created_at: new Date().toISOString(),
  };

  if (dbConnected && pool) {
    const { rows } = await pool.query(
      `INSERT INTO deployments (revision, service_name, environment, image_tag, commit_sha, status, triggered_by, duration_seconds, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        newItem.revision,
        newItem.service_name,
        newItem.environment,
        newItem.image_tag,
        newItem.commit_sha,
        newItem.status,
        newItem.triggered_by,
        newItem.duration_seconds,
        newItem.notes,
      ]
    );
    return { item: rows[0], dataSource: 'postgresql' };
  }

  simulatedState.deployments.unshift(newItem);
  return { item: newItem, dataSource: 'simulated_memory' };
}

async function getIncidents() {
  if (dbConnected && pool) {
    const { rows } = await pool.query('SELECT * FROM incidents ORDER BY created_at DESC LIMIT 50');
    return { items: rows, dataSource: 'postgresql' };
  }
  return {
    items: [...simulatedState.incidents].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    dataSource: 'simulated_memory',
  };
}

async function createIncident(payload) {
  const item = {
    id: simulatedState.incidents.length + 1,
    title: payload.title,
    severity: payload.severity,
    environment: payload.environment,
    service_name: payload.service_name,
    status: payload.status || 'open',
    root_cause: payload.root_cause || '',
    created_at: new Date().toISOString(),
    resolved_at: payload.status === 'resolved' ? new Date().toISOString() : null,
  };

  if (dbConnected && pool) {
    const { rows } = await pool.query(
      `INSERT INTO incidents (title, severity, environment, service_name, status, root_cause, resolved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [item.title, item.severity, item.environment, item.service_name, item.status, item.root_cause, item.resolved_at]
    );
    return { item: rows[0], dataSource: 'postgresql' };
  }

  simulatedState.incidents.unshift(item);
  return { item, dataSource: 'simulated_memory' };
}

async function resolveIncident(id) {
  if (dbConnected && pool) {
    const { rows } = await pool.query(
      `UPDATE incidents SET status = 'resolved', resolved_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );
    return rows[0] || null;
  }
  const found = simulatedState.incidents.find((i) => i.id === Number(id));
  if (!found) return null;
  found.status = 'resolved';
  found.resolved_at = new Date().toISOString();
  return found;
}

async function getRollbacks() {
  if (dbConnected && pool) {
    const { rows } = await pool.query('SELECT * FROM rollbacks ORDER BY created_at DESC LIMIT 50');
    return { items: rows, dataSource: 'postgresql' };
  }
  return {
    items: [...simulatedState.rollbacks].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    dataSource: 'simulated_memory',
  };
}

async function createRollback(payload) {
  const item = {
    id: simulatedState.rollbacks.length + 1,
    environment: payload.environment,
    service_name: payload.service_name,
    from_version: payload.from_version,
    to_version: payload.to_version,
    from_revision: payload.from_revision,
    to_revision: payload.to_revision,
    trigger_type: payload.trigger_type || 'manual',
    reason: payload.reason,
    status: 'completed',
    created_at: new Date().toISOString(),
  };

  if (dbConnected && pool) {
    const { rows } = await pool.query(
      `INSERT INTO rollbacks (environment, service_name, from_version, to_version, from_revision, to_revision, trigger_type, reason, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        item.environment,
        item.service_name,
        item.from_version,
        item.to_version,
        item.from_revision,
        item.to_revision,
        item.trigger_type,
        item.reason,
        item.status,
      ]
    );
    return { item: rows[0], dataSource: 'postgresql' };
  }

  simulatedState.rollbacks.unshift(item);
  return { item, dataSource: 'simulated_memory' };
}

function getPipelines() {
  return { items: simulatedState.pipelines, dataSource: 'simulated_memory' };
}

module.exports = {
  initDatabase,
  closeDatabase,
  isDbConnected,
  getDeployments,
  createDeployment,
  getIncidents,
  createIncident,
  resolveIncident,
  getRollbacks,
  createRollback,
  getPipelines,
};
