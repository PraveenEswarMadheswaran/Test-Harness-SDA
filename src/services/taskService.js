'use strict';

const { NotFoundError, ValidationError } = require('../utils/errors');
const { paginate } = require('../utils/pagination');

/** Tasks belong to a project; any project member may create, edit, assign or delete them. */
function createTaskService({ store, projectService }) {
  function assertAssignable(project, assigneeId) {
    if (assigneeId && !project.members.includes(assigneeId)) {
      throw new ValidationError('Invalid assignee', [
        { field: 'assigneeId', message: 'must be a member of the project' },
      ]);
    }
  }

  async function findTaskInProject(projectId, taskId) {
    const task = await store.tasks.findById(taskId);
    // A task ID from another project is treated as not found.
    if (!task || task.projectId !== projectId) throw new NotFoundError('Task not found');
    return task;
  }

  async function create(projectId, userId, data) {
    const project = await projectService.getProjectForMember(projectId, userId);
    assertAssignable(project, data.assigneeId);

    const now = new Date().toISOString();
    return store.tasks.insert({
      projectId,
      title: data.title,
      description: data.description,
      status: data.status,
      priority: data.priority,
      dueDate: data.dueDate,
      assigneeId: data.assigneeId,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });
  }

  /** @param {{ status?: string, priority?: string }} filters */
  async function list(projectId, userId, filters, pagination) {
    await projectService.getProjectForMember(projectId, userId);
    const query = { projectId };
    if (filters.status) query.status = filters.status;
    if (filters.priority) query.priority = filters.priority;
    const tasks = await store.tasks.find(query);
    return paginate(tasks, pagination);
  }

  async function get(projectId, taskId, userId) {
    await projectService.getProjectForMember(projectId, userId);
    return findTaskInProject(projectId, taskId);
  }

  async function update(projectId, taskId, userId, changes) {
    const project = await projectService.getProjectForMember(projectId, userId);
    await findTaskInProject(projectId, taskId);
    if ('assigneeId' in changes) assertAssignable(project, changes.assigneeId);
    return store.tasks.update(taskId, { ...changes, updatedAt: new Date().toISOString() });
  }

  async function remove(projectId, taskId, userId) {
    await get(projectId, taskId, userId);
    await store.comments.deleteMany({ taskId });
    await store.tasks.delete(taskId);
  }

  /** Assign to a project member, or pass null to unassign. */
  async function assign(projectId, taskId, userId, assigneeId) {
    return update(projectId, taskId, userId, { assigneeId });
  }

  return { create, list, get, update, remove, assign };
}

module.exports = { createTaskService };
