'use strict';

const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const schemas = require('../utils/schemas');

/** Mounted at /api/projects/:projectId/tasks/:taskId/comments (authentication required). */
function createCommentsRouter({ commentService }) {
  const router = express.Router({ mergeParams: true });

  router.post('/', validate(schemas.comment), asyncHandler(async (req, res) => {
    const { projectId, taskId } = req.params;
    const comment = await commentService.add(projectId, taskId, req.user.id, req.validated.body);
    res.status(201).json({ data: comment });
  }));

  router.get('/', asyncHandler(async (req, res) => {
    const { projectId, taskId } = req.params;
    const pagination = parsePagination(req.query);
    res.json(await commentService.list(projectId, taskId, req.user.id, pagination));
  }));

  return router;
}

module.exports = { createCommentsRouter };
