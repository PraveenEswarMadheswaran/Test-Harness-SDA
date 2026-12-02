'use strict';

const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');

/**
 * GET /health - liveness: the process is up and serving HTTP.
 * GET /ready  - readiness: dependencies are available and we are not shutting down.
 */
function createHealthRouter({ store }) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
  });

  router.get('/ready', asyncHandler(async (req, res) => {
    if (req.app.locals.shuttingDown) {
      return res.status(503).json({ status: 'shutting_down' });
    }

    let storeReady = false;
    try {
      storeReady = await store.isReady();
    } catch {
      storeReady = false;
    }

    return res.status(storeReady ? 200 : 503).json({
      status: storeReady ? 'ready' : 'not_ready',
      checks: { store: storeReady ? 'ok' : 'unavailable' },
    });
  }));

  return router;
}

module.exports = { createHealthRouter };
