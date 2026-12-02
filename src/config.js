'use strict';

/**
 * Application configuration, loaded from environment variables with sensible defaults.
 *
 * Supported variables:
 *   PORT        - HTTP port (default 3000)
 *   JWT_SECRET  - secret used to sign JWTs (REQUIRED when NODE_ENV=production)
 *   LOG_LEVEL   - silent | error | warn | info | debug (default "info", "silent" under test)
 *   NODE_ENV    - development | test | production (default "development")
 */

// !!! DEV-ONLY FALLBACK !!!
// Used only when JWT_SECRET is not set outside production, so the app runs out of the box
// locally and in tests. Production startup fails fast instead of falling back to this value.
const DEV_ONLY_JWT_SECRET = 'dev-only-insecure-jwt-secret-do-not-use-in-production';

const LOG_LEVELS = ['silent', 'error', 'warn', 'info', 'debug'];
const JWT_EXPIRES_IN_SECONDS = 60 * 60; // 1 hour

function parsePort(rawValue, fallback) {
  if (rawValue === undefined || rawValue === '') return fallback;
  const port = Number(rawValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT "${rawValue}": must be an integer between 1 and 65535`);
  }
  return port;
}

/**
 * Build a frozen config object from an environment map.
 * Accepts the env as a parameter so tests can exercise it without touching process.env.
 */
function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  let jwtSecret = env.JWT_SECRET;
  if (!jwtSecret) {
    if (isProduction) {
      throw new Error('JWT_SECRET environment variable is required when NODE_ENV=production');
    }
    jwtSecret = DEV_ONLY_JWT_SECRET;
  }

  const logLevel = (env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info')).toLowerCase();
  if (!LOG_LEVELS.includes(logLevel)) {
    throw new Error(`Invalid LOG_LEVEL "${logLevel}": expected one of ${LOG_LEVELS.join(', ')}`);
  }

  return Object.freeze({
    port: parsePort(env.PORT, 3000),
    nodeEnv,
    isProduction,
    logLevel,
    jwtSecret,
    usingDevJwtSecret: jwtSecret === DEV_ONLY_JWT_SECRET,
    jwtExpiresInSeconds: JWT_EXPIRES_IN_SECONDS,
    // Low cost factor under test keeps the suite fast; 10 is a reasonable production default.
    bcryptRounds: nodeEnv === 'test' ? 4 : 10,
  });
}

module.exports = { loadConfig, DEV_ONLY_JWT_SECRET, LOG_LEVELS };
