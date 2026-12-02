'use strict';

const { buildTestServices } = require('../../helpers/testApp');
const { ForbiddenError, NotFoundError } = require('../../../src/utils/errors');

describe('projectService', () => {
  let services;
  let owner;
  let member;
  let outsider;

  beforeEach(async () => {
    services = buildTestServices();
    const { authService } = services;
    owner = await authService.register({ email: 'owner@example.com', password: 'Password123!', name: 'Owner' });
    member = await authService.register({ email: 'member@example.com', password: 'Password123!', name: 'Member' });
    outsider = await authService.register({ email: 'out@example.com', password: 'Password123!', name: 'Out' });
  });

  const createProject = (name = 'Apollo') =>
    services.projectService.create(owner.id, { name, description: 'Moon mission' });

  it('creates a project owned by the creator, who is also a member', async () => {
    const project = await createProject();
    expect(project).toMatchObject({ name: 'Apollo', ownerId: owner.id, members: [owner.id] });
    expect(project.createdAt).toBe(project.updatedAt);
  });

  it('lists only projects the user belongs to, paginated', async () => {
    await createProject('A');
    await createProject('B');
    await services.projectService.create(outsider.id, { name: 'Other', description: '' });

    const page = await services.projectService.list(owner.id, { page: 1, limit: 1 });
    expect(page.data.map((p) => p.name)).toEqual(['A']);
    expect(page.pagination).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
  });

  it('hides projects from non-members with a 404', async () => {
    const project = await createProject();
    await expect(services.projectService.get(project.id, outsider.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(services.projectService.get('missing', owner.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('lets the owner update a project', async () => {
    const project = await createProject();
    const updated = await services.projectService.update(project.id, owner.id, { name: 'Artemis' });
    expect(updated.name).toBe('Artemis');
    expect(updated.description).toBe('Moon mission');
  });

  it('adds members idempotently and forbids non-owners from managing the project', async () => {
    const project = await createProject();
    await services.projectService.addMember(project.id, owner.id, member.id);
    const again = await services.projectService.addMember(project.id, owner.id, member.id);
    expect(again.members).toEqual([owner.id, member.id]);

    await expect(services.projectService.update(project.id, member.id, { name: 'X' }))
      .rejects.toBeInstanceOf(ForbiddenError);
    await expect(services.projectService.remove(project.id, member.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(services.projectService.addMember(project.id, member.id, outsider.id))
      .rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects adding a user that does not exist', async () => {
    const project = await createProject();
    await expect(services.projectService.addMember(project.id, owner.id, 'ghost'))
      .rejects.toThrow(new NotFoundError('User not found'));
  });

  it('deletes a project and cascades to its tasks and comments', async () => {
    const { projectService, taskService, commentService, store } = services;
    const project = await createProject();
    const keep = await createProject('Keep');
    const task = await taskService.create(project.id, owner.id, { title: 'T', assigneeId: null });
    await taskService.create(keep.id, owner.id, { title: 'Other', assigneeId: null });
    await commentService.add(project.id, task.id, owner.id, { body: 'hello' });

    await projectService.remove(project.id, owner.id);

    expect(await store.projects.findById(project.id)).toBeNull();
    expect(await store.tasks.count({ projectId: project.id })).toBe(0);
    expect(await store.comments.count({ projectId: project.id })).toBe(0);
    expect(await store.tasks.count({ projectId: keep.id })).toBe(1);
  });
});
