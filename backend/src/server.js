require('dotenv').config();
const { createApp } = require('./app');
const { getConfig, verifySecretsSource } = require('./config/env');
const { initDatabase, closeDatabase } = require('./db/store');
const logger = require('./config/logger');

async function startServer() {
  const cfg = getConfig();
  await verifySecretsSource();
  await initDatabase();

  const app = createApp();
  const server = app.listen(cfg.port, cfg.host, () => {
    logger.info('DevOpsFlow backend listening', {
      host: cfg.host,
      port: cfg.port,
      demoMode: cfg.demoMode,
      appEnv: cfg.appEnv,
    });
  });

  // Graceful shutdown for Kubernetes SIGTERM / SIGINT
  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, starting graceful shutdown`);
    server.close(async () => {
      await closeDatabase();
      logger.info('HTTP server and database connections closed');
      process.exit(0);
    });
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});
