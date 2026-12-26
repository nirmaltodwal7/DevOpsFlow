const winston = require('winston');

const logLevel = process.env.LOG_LEVEL || 'info';
const appEnv = process.env.APP_ENV || 'local';

const logger = winston.createLogger({
  level: logLevel,
  defaultMeta: {
    service: 'devopsflow-backend',
    environment: appEnv,
  },
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
  ],
});

module.exports = logger;
