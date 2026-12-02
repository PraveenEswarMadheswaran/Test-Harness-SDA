'use strict';

const { ForbiddenError, NotFoundError } = require('../utils/errors');
const { paginate } = require('../utils/pagination');

/**
 * Projects are owned by one user and may have additional members.
 * Members can read the project and work on its tasks; only the owner can
 * change the project itself, add members or delete it.
 */
function createProjectService({ store }) {
  async function getProjectForMember(projectId, userId) {
    const project = await store.projects.findById(projectId);
    // Non-members get 404 rather than 403 so project IDs cannot be probed.
    if (!project || !project.members.includes(userId)) {
      throw new NotFoundError('Project not found');
    }
    return project;
  }

  async function getProjectForOwner(projectId, userId) {
    const project = await getProjectForMember(projectId, userId);
    if (project.ownerId !== userId) {
      throw new ForbiddenError('Only the project owner can perform this action');
    }
    return project;
  }

  async function create(ownerId, { name, description }) {
    const now = new Date().toISOString();
    return store.projects.insert({
      name,
      description,
      ownerId,
      members: [ownerId],
      createdAt: now,
      updatedAt: now,
    });
  }

  async function list(userId, pagination) {
    const projects = await store.projects.find({ members: userId });
    return paginate(projects, pagination);
  }

  async function update(projectId, userId, changes) {
    await getProjectForOwner(projectId, userId);
    return store.projects.update(projectId, { ...changes, updatedAt: new Date().toISOString() });
  }

  /** Delete a project together with its tasks and comments. */
  async function remove(projectId, userId) {
    await getProjectForOwner(projectId, userId);
    await store.comments.deleteMany({ projectId });
    await store.tasks.deleteMany({ projectId });
    await store.projects.delete(projectId);
  }

  /** Add an existing user as a member. Idempotent. */
  async function addMember(projectId, userId, memberId) {
    const project = await getProjectForOwner(projectId, userId);
    const member = await store.users.findById(memberId);
    if (!member) throw new NotFoundError('User not found');
    if (project.members.includes(memberId)) return project;

    return store.projects.update(projectId, {
      members: [...project.members, memberId],
      updatedAt: new Date().toISOString(),
    });
  }

  return {
    create,
    list,
    get: getProjectForMember,
    getProjectForMember,
    update,
    remove,
    addMember,
  };
}

module.exports = { createProjectService };
