'use strict';

const { UnauthorizedError } = require('../utils/errors');
const { asyncHandler } = require('../utils/asyncHandler');

/**
 * Require a valid "Authorization: Bearer <jwt>" header.
 * On success, the authenticated (public) user is attached as req.user.
 */
function createAuthMiddleware(authService) {
  return asyncHandler(async (req, _res, next) => {
    const header = req.get('authorization') || '';
    const [scheme, token, ...rest] = header.split(' ');
    if (!/^Bearer$/i.test(scheme) || !token || rest.length > 0) {
      throw new UnauthorizedError('Missing or malformed Authorization header');
    }

    const payload = authService.verifyToken(token);
    const user = await authService.getUserById(payload.sub);
    if (!user) throw new UnauthorizedError('User no longer exists');

    req.user = user;
    next();
  });
}

module.exports = { createAuthMiddleware };
