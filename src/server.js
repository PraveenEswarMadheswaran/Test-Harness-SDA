'use strict';

const { loadConfig } = require('./config');
const { createLogger } = require('./logger');
const { createStore } = require('./store');
const { createApp } = require('./app');

const SHUTDOWN_TIMEOUT_MS = 10_000;

function start() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    // The logger depends on config, so report config errors directly as JSON.
    process.stderr.write(`${JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      message: 'Invalid configuration',
      error: err.message,
    })}\n`);
    process.exit(1);
  }

  const logger = createLogger({ level: config.logLevel, base: { service: 'taskflow-api' } });
  if (config.usingDevJwtSecret) {
    logger.warn('JWT_SECRET is not set; using the DEV-ONLY fallback secret. Never do this in production.');
  }

  const store = createStore();
  const app = createApp({ config, store, logger });

  const server = app.listen(config.port, () => {
    logger.info('Server listening', { port: config.port, nodeEnv: config.nodeEnv });
  });

  let shuttingDown = false;
  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Shutdown signal received, draining connections', { signal });

    // Fail readiness immediately so the load balancer stops routing new traffic.
    app.locals.shuttingDown = true;

    server.close(async (err) => {
      await store.close();
      if (err) logger.error('Error while closing server', { err });
      logger.info('Shutdown complete');
      process.exit(err ? 1 : 0);
    });

    // Don't hang forever on keep-alive connections.
    setTimeout(() => {
      logger.error('Forced shutdown after timeout', { timeoutMs: SHUTDOWN_TIMEOUT_MS });
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { err: reason instanceof Error ? reason : new Error(String(reason)) });
  });

  return server;
}

if (require.main === module) {
  start();
}

module.exports = { start };
