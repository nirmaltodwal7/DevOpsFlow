const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { getConfig } = require('./config/env');
const { register } = require('./config/metrics');
const { observabilityMiddleware, errorHandler } = require('./middleware/security');
const apiRouter = require('./routes/api');

function createApp() {
  const cfg = getConfig();
  const app = express();

  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet());

  // CORS
  app.use(
    cors({
      origin: cfg.corsOrigin.split(',').map((s) => s.trim()),
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-api-token'],
    })
  );

  // Rate limiting (relaxed in local/demo mode; health endpoint excluded)
  app.use(
    '/api',
    rateLimit({
      windowMs: cfg.rateLimitWindowMs,
      max: cfg.demoMode ? Math.max(cfg.rateLimitMax, 5000) : cfg.rateLimitMax,
      skip: (req) => req.path === '/health',
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'TooManyRequests', message: 'Rate limit exceeded. Please retry later.' },
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(observabilityMiddleware);

  // Prometheus metrics endpoint
  app.get('/metrics', async (req, res, next) => {
    try {
      res.set('Content-Type', register.contentType);
      res.end(await register.metrics());
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', apiRouter);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: 'NotFound', message: `Route ${req.originalUrl} not found` });
  });

  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
