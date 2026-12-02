'use strict';

const { paginate } = require('../utils/pagination');

function createCommentService({ store, taskService }) {
  async function add(projectId, taskId, userId, { body }) {
    // Reuses the task lookup so membership and task ownership are enforced in one place.
    await taskService.get(projectId, taskId, userId);
    return store.comments.insert({
      projectId,
      taskId,
      authorId: userId,
      body,
      createdAt: new Date().toISOString(),
    });
  }

  async function list(projectId, taskId, userId, pagination) {
    await taskService.get(projectId, taskId, userId);
    const comments = await store.comments.find({ taskId });
    return paginate(comments, pagination);
  }

  return { add, list };
}

module.exports = { createCommentService };
