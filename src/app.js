'use strict';

const path = require('node:path');
const express = require('express');
const { createServices } = require('./services');
const { createAuthMiddleware } = require('./middleware/auth');
const { createRequestLogger } = require('./middleware/requestLogger');
const { createErrorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { createHealthRouter } = require('./routes/health');
const { createAuthRouter } = require('./routes/auth');
const { createProjectsRouter } = require('./routes/projects');
const { createTasksRouter } = require('./routes/tasks');
const { createCommentsRouter } = require('./routes/comments');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

/**
 * Build the Express application. Does NOT call listen(), so tests can drive it
 * through supertest and server.js controls the process lifecycle.
 *
 * @param {object} deps
 * @param {object} deps.config  result of loadConfig()
 * @param {object} deps.store   a store implementing the interface in store/index.js
 * @param {object} deps.logger  result of createLogger()
 */
function createApp({ config, store, logger }) {
  const services = createServices({ store, config });
  const requireAuth = createAuthMiddleware(services.authService);

  const app = express();
  app.disable('x-powered-by');
  // Flipped by server.js on SIGTERM so /ready fails and traffic drains before exit.
  app.locals.shuttingDown = false;

  app.use(createRequestLogger(logger));
  app.use(express.json({ limit: '100kb' }));

  app.use(createHealthRouter({ store }));

  // Browser frontend (public/index.html at "/"). Only existing files are served; any
  // other path falls through to the API routers and the JSON 404 handler unchanged.
  app.use(express.static(PUBLIC_DIR, { index: 'index.html', redirect: false }));

  const api = express.Router();
  api.use('/auth', createAuthRouter({ authService: services.authService, requireAuth }));

  // Everything below requires a valid JWT.
  api.use(requireAuth);
  // Most specific mounts first so nested routes are not shadowed.
  api.use('/projects/:projectId/tasks/:taskId/comments', createCommentsRouter(services));
  api.use('/projects/:projectId/tasks', createTasksRouter(services));
  api.use('/projects', createProjectsRouter(services));

  app.use('/api', api);

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}

module.exports = { createApp };
