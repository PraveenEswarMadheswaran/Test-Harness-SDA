'use strict';

const { createAuthService } = require('./authService');
const { createProjectService } = require('./projectService');
const { createTaskService } = require('./taskService');
const { createCommentService } = require('./commentService');

/** Wire all services together around a single store instance. */
function createServices({ store, config }) {
  const authService = createAuthService({ store, config });
  const projectService = createProjectService({ store });
  const taskService = createTaskService({ store, projectService });
  const commentService = createCommentService({ store, taskService });
  return { authService, projectService, taskService, commentService };
}

module.exports = { createServices };
