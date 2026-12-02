'use strict';

const { buildTestServices } = require('../../helpers/testApp');
const { NotFoundError } = require('../../../src/utils/errors');

describe('commentService', () => {
  let services;
  let owner;
  let outsider;
  let project;
  let task;

  beforeEach(async () => {
    services = buildTestServices();
    const { authService, projectService, taskService } = services;
    owner = await authService.register({ email: 'o@example.com', password: 'Password123!', name: 'O' });
    outsider = await authService.register({ email: 'x@example.com', password: 'Password123!', name: 'X' });
    project = await projectService.create(owner.id, { name: 'P', description: '' });
    task = await taskService.create(project.id, owner.id, { title: 'T', assigneeId: null });
  });

  it('adds a comment authored by the current user', async () => {
    const comment = await services.commentService.add(project.id, task.id, owner.id, { body: 'Looks good' });
    expect(comment).toMatchObject({ projectId: project.id, taskId: task.id, authorId: owner.id, body: 'Looks good' });
  });

  it('lists comments for a task in order, paginated', async () => {
    const { commentService } = services;
    for (const body of ['first', 'second', 'third']) {
      await commentService.add(project.id, task.id, owner.id, { body });
    }
    const page = await commentService.list(project.id, task.id, owner.id, { page: 2, limit: 2 });
    expect(page.data.map((c) => c.body)).toEqual(['third']);
    expect(page.pagination.total).toBe(3);
  });

  it('rejects comments from non-members and on missing tasks', async () => {
    const { commentService } = services;
    await expect(commentService.add(project.id, task.id, outsider.id, { body: 'x' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(commentService.list(project.id, 'missing', owner.id, { page: 1, limit: 20 }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});
