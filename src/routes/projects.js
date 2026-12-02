'use strict';

const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const schemas = require('../utils/schemas');

/** Mounted at /api/projects (authentication required). */
function createProjectsRouter({ projectService }) {
  const router = express.Router();

  router.post('/', validate(schemas.project), asyncHandler(async (req, res) => {
    const project = await projectService.create(req.user.id, req.validated.body);
    res.status(201).json({ data: project });
  }));

  router.get('/', asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    res.json(await projectService.list(req.user.id, pagination));
  }));

  router.get('/:projectId', asyncHandler(async (req, res) => {
    const project = await projectService.get(req.params.projectId, req.user.id);
    res.json({ data: project });
  }));

  router.patch(
    '/:projectId',
    validate(schemas.project, { partial: true }),
    asyncHandler(async (req, res) => {
      const project = await projectService.update(req.params.projectId, req.user.id, req.validated.body);
      res.json({ data: project });
    }),
  );

  router.delete('/:projectId', asyncHandler(async (req, res) => {
    await projectService.remove(req.params.projectId, req.user.id);
    res.status(204).end();
  }));

  router.post('/:projectId/members', validate(schemas.addMember), asyncHandler(async (req, res) => {
    const project = await projectService.addMember(
      req.params.projectId,
      req.user.id,
      req.validated.body.userId,
    );
    res.json({ data: project });
  }));

  return router;
}

module.exports = { createProjectsRouter };
