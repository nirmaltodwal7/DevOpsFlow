const logger = require('./logger');

/**
 * Loads runtime configuration from environment variables.
 * In AWS staging/production, sensitive values are injected via AWS Secrets Manager
 * or Kubernetes External Secrets / CSI driver, never hardcoded.
 */
function getConfig() {
  const demoMode = process.env.DEMO_MODE !== 'false';
  return {
    port: parseInt(process.env.PORT || '4000', 10),
    host: process.env.HOST || '0.0.0.0',
    nodeEnv: process.env.NODE_ENV || 'development',
    appEnv: process.env.APP_ENV || 'local',
    demoMode,
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '300', 10),
    databaseUrl: process.env.DATABASE_URL || '',
    apiAdminToken: process.env.API_ADMIN_TOKEN || '',
    awsRegion: process.env.AWS_REGION || 'us-east-1',
    eksClusterName: process.env.EKS_CLUSTER_NAME || 'devopsflow-staging-eks',
    secretsManagerId: process.env.AWS_SECRETS_MANAGER_SECRET_ID || '',
  };
}

/**
 * Placeholder hook for AWS Secrets Manager integration.
 * In production EKS, secrets are mounted via AWS Secrets & Configuration Provider (ASCP)
 * or fetched via @aws-sdk/client-secrets-manager using IRSA (IAM Roles for Service Accounts).
 */
async function verifySecretsSource() {
  const cfg = getConfig();
  if (cfg.appEnv !== 'local' && cfg.secretsManagerId) {
    logger.info('AWS Secrets Manager configured for runtime secret resolution', {
      secretId: cfg.secretsManagerId,
      region: cfg.awsRegion,
    });
  } else {
    logger.info('Running in local/demo mode using environment configuration');
  }
}

module.exports = { getConfig, verifySecretsSource };
