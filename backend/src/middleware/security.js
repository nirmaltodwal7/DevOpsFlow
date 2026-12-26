const logger = require('../config/logger');
const { getConfig } = require('../config/env');
const {
  httpRequestsTotal,
  httpErrorsTotal,
  httpRequestDurationSeconds,
} = require('../config/metrics');

// Track live runtime request statistics for /api/metrics
const runtimeStats = {
  totalRequests: 0,
  totalErrors: 0,
  latenciesMs: [],
};

function observabilityMiddleware(req, res, next) {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const durationNs = Number(process.hrtime.bigint() - start);
    const durationSec = durationNs / 1e9;
    const durationMs = durationNs / 1e6;
    const route = req.route ? req.route.path : req.path;
    const status = String(res.statusCode);

    httpRequestsTotal.inc({ method: req.method, route, status_code: status });
    httpRequestDurationSeconds.observe({ method: req.method, route, status_code: status }, durationSec);

    runtimeStats.totalRequests += 1;
    runtimeStats.latenciesMs.push(durationMs);
    if (runtimeStats.latenciesMs.length > 200) {
      runtimeStats.latenciesMs.shift();
    }

    if (res.statusCode >= 400) {
      httpErrorsTotal.inc({ method: req.method, route, status_code: status });
      runtimeStats.totalErrors += 1;
    }

    logger.info('HTTP request', {
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
    });
  });

  next();
}

function requireAdminInNonDemo(req, res, next) {
  const cfg = getConfig();
  if (cfg.demoMode) {
    return next();
  }
  const token = req.headers['x-api-token'];
  if (!cfg.apiAdminToken || token !== cfg.apiAdminToken) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Valid x-api-token header is required when DEMO_MODE=false',
    });
  }
  return next();
}

function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'ValidationError',
        details: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
    }
    req.validatedBody = parsed.data;
    return next();
  };
}

function errorHandler(err, req, res, _next) {
  logger.error('Unhandled API error', {
    message: err.message,
    stack: err.stack,
    path: req.originalUrl,
  });
  res.status(err.status || 500).json({
    error: 'InternalServerError',
    message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred' : err.message,
  });
}

function getRuntimeStats() {
  const samples = runtimeStats.latenciesMs;
  const avgLatencyMs = samples.length
    ? Number((samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(2))
    : 0;
  const errorRatePct = runtimeStats.totalRequests
    ? Number(((runtimeStats.totalErrors / runtimeStats.totalRequests) * 100).toFixed(2))
    : 0;

  return {
    totalRequests: runtimeStats.totalRequests,
    totalErrors: runtimeStats.totalErrors,
    avgLatencyMs,
    errorRatePct,
  };
}

module.exports = {
  observabilityMiddleware,
  requireAdminInNonDemo,
  validateBody,
  errorHandler,
  getRuntimeStats,
};
