'use strict';

const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const schemas = require('../utils/schemas');

function createAuthRouter({ authService, requireAuth }) {
  const router = express.Router();

  // POST /api/auth/register
  router.post('/register', validate(schemas.register), asyncHandler(async (req, res) => {
    const user = await authService.register(req.validated.body);
    res.status(201).json({ data: user });
  }));

  // POST /api/auth/login
  router.post('/login', validate(schemas.login), asyncHandler(async (req, res) => {
    const result = await authService.login(req.validated.body);
    res.json({ data: result });
  }));

  // GET /api/auth/me
  router.get('/me', requireAuth, (req, res) => {
    res.json({ data: req.user });
  });

  return router;
}

module.exports = { createAuthRouter };
