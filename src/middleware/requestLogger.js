'use strict';

const { randomUUID } = require('node:crypto');

// Accept a caller-supplied request ID only if it looks sane (prevents log injection).
const REQUEST_ID_PATTERN = /^[\w-]{1,128}$/;
const PROBE_PATHS = new Set(['/health', '/ready']);

/**
 * Assign a request ID (echoed in the X-Request-Id header) and log one line per request.
 * Kubernetes probe traffic is logged at debug level to keep logs quiet.
 */
function createRequestLogger(logger) {
  return function requestLogger(req, res, next) {
    const incomingId = req.get('x-request-id');
    req.id = incomingId && REQUEST_ID_PATTERN.test(incomingId) ? incomingId : randomUUID();
    res.set('X-Request-Id', req.id);

    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const level = PROBE_PATHS.has(req.path) ? 'debug' : 'info';
      logger[level]('Request completed', {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
      });
    });

    next();
  };
}

module.exports = { createRequestLogger };
