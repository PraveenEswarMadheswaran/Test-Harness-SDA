'use strict';

/**
 * Express 4 does not forward rejected promises to the error handler.
 * Wrap async route handlers so any thrown/rejected error reaches next().
 */
function asyncHandler(fn) {
  return function asyncRouteHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = { asyncHandler };
