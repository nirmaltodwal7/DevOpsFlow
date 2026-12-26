const express = require('express');
const os = require('os');
const { z } = require('zod');
const store = require('../db/store');
const { getConfig } = require('../config/env');
const { deploymentsTotal, rollbacksTotal } = require('../config/metrics');
const {
  requireAdminInNonDemo,
  validateBody,
  getRuntimeStats,
} = require('../middleware/security');

const router = express.Router();

const deploymentSchema = z.object({
  service_name: z.string().min(2).max(100),
  environment: z.enum(['development', 'staging', 'production']),
  image_tag: z.string().min(3).max(128),
  commit_sha: z.string().min(7).max(64),
  status: z.enum(['succeeded', 'failed', 'in_progress']).optional(),
  triggered_by: z.string().min(2).max(100).optional(),
  notes: z.string().max(500).optional(),
});

const incidentSchema = z.object({
  title: z.string().min(5).max(200),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  environment: z.enum(['development', 'staging', 'production']),
  service_name: z.string().min(2).max(100),
  root_cause: z.string().max(1000).optional(),
});

const rollbackSchema = z.object({
  environment: z.enum(['staging', 'production']),
  service_name: z.string().min(2).max(100),
  from_version: z.string().min(3).max(128),
  to_version: z.string().min(3).max(128),
  from_revision: z.number().int().positive(),
  to_revision: z.number().int().positive(),
  trigger_type: z.enum(['manual', 'automated']).optional(),
  reason: z.string().min(5).max(500),
});

// GET /api/health - Live backend & database health check
router.get('/health', (req, res) => {
  const cfg = getConfig();
  res.json({
    status: 'healthy',
    live: true,
    service: 'devopsflow-backend',
    version: '1.0.0',
    environment: cfg.appEnv,
    demoMode: cfg.demoMode,
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    database: {
      connected: store.isDbConnected(),
      mode: store.isDbConnected() ? 'postgresql' : 'in-memory-demo-fallback',
    },
    timestamp: new Date().toISOString(),
  });
});

// GET /api/metrics - Combines live Node.js/API telemetry with clearly tagged simulated EKS/AWS metrics
router.get('/metrics', async (req, res, next) => {
  try {
    const runtime = getRuntimeStats();
    const mem = process.memoryUsage();
    const deployments = await store.getDeployments();
    const succeeded = deployments.items.filter((d) => d.status === 'succeeded').length;
    const failed = deployments.items.filter((d) => d.status === 'failed').length;

    res.json({
      timestamp: new Date().toISOString(),
      liveRuntime: {
        isSimulated: false,
        source: 'live-nodejs-process',
        uptimeSeconds: Number(process.uptime().toFixed(2)),
        memoryRssMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
        heapUsedMb: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
        cpuLoadAvg1m: Number(os.loadavg()[0].toFixed(2)),
        totalRequests: runtime.totalRequests,
        avgApiLatencyMs: runtime.avgLatencyMs,
        errorRatePct: runtime.errorRatePct,
      },
      simulatedCluster: {
        isSimulated: true,
        source: 'simulated-demo-telemetry',
        notice: 'Simulated Kubernetes/AWS metrics for local demonstration. Not live AWS data.',
        cpuUtilizationPct: 38.4,
        memoryUtilizationPct: 54.2,
        activePods: 14,
        desiredPods: 14,
        failedPods: 0,
        successfulDeployments: succeeded,
        failedDeployments: failed,
        infrastructureHealthPct: 99.95,
        estimatedMonthlyAwsCostUsd: 318.4,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/deployments
router.get('/deployments', async (req, res, next) => {
  try {
    const result = await store.getDeployments();
    res.json({
      dataSource: result.dataSource,
      isSimulated: result.dataSource !== 'postgresql',
      items: result.items,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/deployments
router.post(
  '/deployments',
  requireAdminInNonDemo,
  validateBody(deploymentSchema),
  async (req, res, next) => {
    try {
      const result = await store.createDeployment(req.validatedBody);
      deploymentsTotal.inc({
        environment: result.item.environment,
        status: result.item.status,
      });
      res.status(201).json({
        dataSource: result.dataSource,
        item: result.item,
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/pipelines
router.get('/pipelines', (req, res) => {
  const result = store.getPipelines();
  res.json({
    isSimulated: true,
    notice: 'Simulated GitHub Actions pipeline runs for dashboard demonstration.',
    items: result.items,
  });
});

// GET /api/infrastructure
router.get('/infrastructure', (req, res) => {
  const cfg = getConfig();
  res.json({
    isSimulated: true,
    notice: 'Simulated AWS & Kubernetes topology. Connect AWS credentials + EKS for live state.',
    region: cfg.awsRegion,
    clusterName: cfg.eksClusterName,
    resources: [
      { id: 'vpc-0a91f2', type: 'VPC', name: 'devopsflow-vpc', cidr: '10.20.0.0/16', environment: 'staging', status: 'healthy', azCount: 2 },
      { id: 'eks-staging-01', type: 'Amazon EKS', name: 'devopsflow-staging-eks', version: '1.31', environment: 'staging', status: 'healthy', nodes: 3, podsRunning: 14 },
      { id: 'rds-pg-01', type: 'Amazon RDS', name: 'devopsflow-staging-pg', engine: 'PostgreSQL 16.4', environment: 'staging', status: 'healthy', multiAz: false },
      { id: 'alb-01', type: 'ALB Ingress', name: 'devopsflow-staging-alb', environment: 'staging', status: 'healthy', tls: 'ACM TLS 1.3' },
      { id: 'ecr-01', type: 'Amazon ECR', name: 'devopsflow/backend & frontend', environment: 'shared', status: 'healthy', scanOnPush: true },
    ],
    kubernetesPods: [
      { name: 'devopsflow-backend-7d8f9c-x2k9p', namespace: 'staging', status: 'Running', restarts: 0, cpu: '42m', memory: '128Mi', ready: '1/1', node: 'ip-10-20-11-45' },
      { name: 'devopsflow-backend-7d8f9c-m4q8r', namespace: 'staging', status: 'Running', restarts: 0, cpu: '38m', memory: '124Mi', ready: '1/1', node: 'ip-10-20-12-81' },
      { name: 'devopsflow-frontend-5c6b2d-9v1wl', namespace: 'staging', status: 'Running', restarts: 0, cpu: '14m', memory: '48Mi', ready: '1/1', node: 'ip-10-20-11-45' },
      { name: 'devopsflow-frontend-5c6b2d-p7z3n', namespace: 'staging', status: 'Running', restarts: 0, cpu: '12m', memory: '46Mi', ready: '1/1', node: 'ip-10-20-12-81' },
      { name: 'prometheus-server-0', namespace: 'monitoring', status: 'Running', restarts: 0, cpu: '110m', memory: '420Mi', ready: '1/1', node: 'ip-10-20-11-45' },
      { name: 'grafana-6f9c8b-k2m1s', namespace: 'monitoring', status: 'Running', restarts: 0, cpu: '45m', memory: '190Mi', ready: '1/1', node: 'ip-10-20-12-81' },
    ],
  });
});

// GET /api/incidents
router.get('/incidents', async (req, res, next) => {
  try {
    const result = await store.getIncidents();
    res.json({
      dataSource: result.dataSource,
      isSimulated: result.dataSource !== 'postgresql',
      items: result.items,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/incidents
router.post(
  '/incidents',
  requireAdminInNonDemo,
  validateBody(incidentSchema),
  async (req, res, next) => {
    try {
      const result = await store.createIncident(req.validatedBody);
      res.status(201).json({ dataSource: result.dataSource, item: result.item });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/incidents/:id/resolve
router.patch('/incidents/:id/resolve', requireAdminInNonDemo, async (req, res, next) => {
  try {
    const updated = await store.resolveIncident(req.params.id);
    if (!updated) {
      return res.status(404).json({ error: 'NotFound', message: 'Incident not found' });
    }
    return res.json({ item: updated });
  } catch (err) {
    return next(err);
  }
});

// GET /api/rollbacks
router.get('/rollbacks', async (req, res, next) => {
  try {
    const result = await store.getRollbacks();
    res.json({
      dataSource: result.dataSource,
      isSimulated: result.dataSource !== 'postgresql',
      items: result.items,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/rollbacks
router.post(
  '/rollbacks',
  requireAdminInNonDemo,
  validateBody(rollbackSchema),
  async (req, res, next) => {
    try {
      const result = await store.createRollback(req.validatedBody);
      rollbacksTotal.inc({
        environment: result.item.environment,
        trigger_type: result.item.trigger_type,
      });
      res.status(201).json({ dataSource: result.dataSource, item: result.item });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/demo/simulate-failure - Interview Demo Mode: simulates failed deployment + auto-rollback
router.post('/demo/simulate-failure', requireAdminInNonDemo, async (req, res, next) => {
  try {
    const badTag = `sha-bad${Math.floor(1000 + Math.random() * 9000)}`;
    const failedDep = await store.createDeployment({
      service_name: 'devopsflow-backend',
      environment: 'staging',
      image_tag: badTag,
      commit_sha: `${badTag}0000000000000000000000000000000`,
      status: 'failed',
      triggered_by: 'interview-demo-simulator',
      duration_seconds: 32,
      notes: 'Simulated readiness probe failure on /api/health (HTTP 503).',
    });

    const incident = await store.createIncident({
      title: `Staging deployment ${badTag} failed readiness check`,
      severity: 'high',
      environment: 'staging',
      service_name: 'devopsflow-backend',
      status: 'resolved',
      root_cause: 'Simulated bad release detected by Kubernetes readiness probe; automated rollback restored stability.',
    });

    const rollback = await store.createRollback({
      environment: 'staging',
      service_name: 'devopsflow-backend',
      from_version: badTag,
      to_version: 'sha-9a4f2c1',
      from_revision: failedDep.item.revision,
      to_revision: Math.max(1, failedDep.item.revision - 1),
      trigger_type: 'automated',
      reason: `Automated rollback triggered after ${badTag} failed Kubernetes rollout health check.`,
    });

    deploymentsTotal.inc({ environment: 'staging', status: 'failed' });
    rollbacksTotal.inc({ environment: 'staging', trigger_type: 'automated' });

    res.status(201).json({
      simulated: true,
      message: 'Simulated deployment failure, incident creation, and automated rollback completed.',
      failedDeployment: failedDep.item,
      incident: incident.item,
      rollback: rollback.item,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/costs - Simulated AWS cost breakdown
router.get('/costs', (req, res) => {
  res.json({
    isSimulated: true,
    notice: 'Estimated monthly AWS cost model for staging/dev reference architecture. Not live billing data.',
    currency: 'USD',
    estimatedMonthlyTotal: 318.4,
    potentialSavingsMonthly: 112.0,
    breakdown: [
      { service: 'Amazon EKS Control Plane', monthlyCost: 73.0, optimization: 'Shared cluster with namespaces for dev/staging' },
      { id: 'ec2', service: 'EC2 Worker Nodes (2x t3.medium Spot/On-Demand mix)', monthlyCost: 68.5, optimization: 'Use Spot instances for stateless non-prod workloads (~60% savings)' },
      { service: 'Amazon RDS (db.t4g.micro PostgreSQL)', monthlyCost: 18.2, optimization: 'Right-sized Graviton instance; single-AZ in non-prod' },
      { service: 'NAT Gateway (1x AZ in non-prod)', monthlyCost: 45.0, optimization: 'Use 1 NAT Gateway in dev/staging + VPC Gateway Endpoints for S3/ECR' },
      { service: 'Application Load Balancer', monthlyCost: 24.5, optimization: 'Share ALB across services via Kubernetes Ingress host/path rules' },
      { service: 'CloudWatch Logs & Metrics', monthlyCost: 19.2, optimization: 'Set 14-day retention in non-prod and filter debug logs' },
      { service: 'Amazon ECR & S3 State Storage', monthlyCost: 5.0, optimization: 'ECR lifecycle policies keeping last 20 tagged images' },
      { service: 'EBS gp3 Volumes & Data Transfer', monthlyCost: 65.0, optimization: 'Use gp3 instead of gp2 for 20% lower baseline cost' },
    ],
  });
});

// GET /api/logs - Structured logs sample
router.get('/logs', (req, res) => {
  res.json({
    isSimulated: true,
    notice: 'Sample structured JSON logs formatted for Amazon CloudWatch Logs.',
    items: [
      { timestamp: new Date(Date.now() - 45000).toISOString(), level: 'info', service: 'devopsflow-backend', environment: 'staging', message: 'GET /api/health 200 2.1ms' },
      { timestamp: new Date(Date.now() - 32000).toISOString(), level: 'info', service: 'prometheus-scraper', environment: 'staging', message: 'Scraped /metrics endpoint successfully (142 metrics)' },
      { timestamp: new Date(Date.now() - 18000).toISOString(), level: 'warn', service: 'hpa-controller', environment: 'staging', message: 'CPU utilization at 68%, monitoring threshold (75%)' },
      { timestamp: new Date(Date.now() - 5000).toISOString(), level: 'info', service: 'aws-secrets-csi', environment: 'staging', message: 'Verified secret rotation sync with AWS Secrets Manager' },
    ],
  });
});

// GET /api/docs - OpenAPI 3.0 specification
router.get('/docs', (req, res) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'DevOpsFlow Platform API',
      version: '1.0.0',
      description: 'REST API for DevOpsFlow Cloud Infrastructure & CI/CD Automation Platform',
    },
    paths: {
      '/api/health': { get: { summary: 'Live application and PostgreSQL health check' } },
      '/api/metrics': { get: { summary: 'Live Node.js metrics + simulated cluster metrics' } },
      '/api/deployments': {
        get: { summary: 'List deployment history' },
        post: { summary: 'Record or trigger a deployment' },
      },
      '/api/pipelines': { get: { summary: 'List CI/CD pipeline runs' } },
      '/api/infrastructure': { get: { summary: 'Get AWS & Kubernetes infrastructure status' } },
      '/api/incidents': {
        get: { summary: 'List incidents' },
        post: { summary: 'Create an incident' },
      },
      '/api/rollbacks': {
        get: { summary: 'List rollback history' },
        post: { summary: 'Trigger or record a rollback' },
      },
      '/api/costs': { get: { summary: 'Estimated AWS cost breakdown & optimizations' } },
      '/api/demo/simulate-failure': { post: { summary: 'Simulate failed deployment and automated rollback' } },
    },
  });
});

module.exports = router;
