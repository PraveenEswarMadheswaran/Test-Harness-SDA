'use strict';

const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const schemas = require('../utils/schemas');

/** Mounted at /api/projects/:projectId/tasks (authentication required). */
function createTasksRouter({ taskService }) {
  // mergeParams exposes :projectId from the parent mount path.
  const router = express.Router({ mergeParams: true });

  router.post('/', validate(schemas.task), asyncHandler(async (req, res) => {
    const task = await taskService.create(req.params.projectId, req.user.id, req.validated.body);
    res.status(201).json({ data: task });
  }));

  // Supports ?status=todo|in_progress|done&priority=low|medium|high&page=&limit=
  router.get('/', validate(schemas.taskQuery, { source: 'query' }), asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    res.json(await taskService.list(req.params.projectId, req.user.id, req.validated.query, pagination));
  }));

  router.get('/:taskId', asyncHandler(async (req, res) => {
    const task = await taskService.get(req.params.projectId, req.params.taskId, req.user.id);
    res.json({ data: task });
  }));

  router.patch('/:taskId', validate(schemas.task, { partial: true }), asyncHandler(async (req, res) => {
    const { projectId, taskId } = req.params;
    const task = await taskService.update(projectId, taskId, req.user.id, req.validated.body);
    res.json({ data: task });
  }));

  router.delete('/:taskId', asyncHandler(async (req, res) => {
    await taskService.remove(req.params.projectId, req.params.taskId, req.user.id);
    res.status(204).end();
  }));

  // PUT /:taskId/assignee  { "assigneeId": "<userId>" | null }
  router.put('/:taskId/assignee', validate(schemas.assignTask), asyncHandler(async (req, res) => {
    const { projectId, taskId } = req.params;
    const task = await taskService.assign(projectId, taskId, req.user.id, req.validated.body.assigneeId);
    res.json({ data: task });
  }));

  return router;
}

module.exports = { createTasksRouter };
