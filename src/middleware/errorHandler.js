'use strict';

const { AppError, NotFoundError } = require('../utils/errors');

/** Catch-all for unmatched routes; must be registered after every router. */
function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.path} not found`));
}

/** Map body-parser failures and AppErrors to a status code + error payload. */
function classify(err) {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }
  if (err.type === 'entity.parse.failed') {
    return { status: 400, code: 'INVALID_JSON', message: 'Request body contains malformed JSON' };
  }
  if (err.type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  }
  return null;
}

/**
 * Global error handler. Every error response has the same shape:
 *   { "error": { "code": "...", "message": "...", "details"?: [...], "requestId": "..." } }
 * Unexpected errors are logged with their stack and never leak internals to the client.
 */
function createErrorHandler(logger) {
  // Express identifies error handlers by their 4-argument signature, so _next must stay.
  return function errorHandler(err, req, res, _next) {
    let known = classify(err);
    if (!known) {
      logger.error('Unhandled error', { err, requestId: req.id, method: req.method, path: req.originalUrl });
      known = { status: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' };
    }

    const body = { error: { code: known.code, message: known.message } };
    if (known.details !== undefined) body.error.details = known.details;
    if (req.id) body.error.requestId = req.id;

    res.status(known.status).json(body);
  };
}

module.exports = { createErrorHandler, notFoundHandler };
