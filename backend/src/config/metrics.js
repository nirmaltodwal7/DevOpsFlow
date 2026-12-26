const client = require('prom-client');

const register = new client.Registry();

client.collectDefaultMetrics({
  register,
  prefix: 'devopsflow_',
});

const httpRequestsTotal = new client.Counter({
  name: 'devopsflow_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpErrorsTotal = new client.Counter({
  name: 'devopsflow_http_errors_total',
  help: 'Total number of HTTP 4xx and 5xx responses',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: 'devopsflow_http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [register],
});

const deploymentsTotal = new client.Counter({
  name: 'devopsflow_deployments_total',
  help: 'Total deployments tracked by DevOpsFlow',
  labelNames: ['environment', 'status'],
  registers: [register],
});

const rollbacksTotal = new client.Counter({
  name: 'devopsflow_rollbacks_total',
  help: 'Total deployment rollbacks triggered',
  labelNames: ['environment', 'trigger_type'],
  registers: [register],
});

module.exports = {
  register,
  httpRequestsTotal,
  httpErrorsTotal,
  httpRequestDurationSeconds,
  deploymentsTotal,
  rollbacksTotal,
};
