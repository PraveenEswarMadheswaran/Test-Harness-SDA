'use strict';

const { buildTestServices } = require('../../helpers/testApp');
const { NotFoundError, ValidationError } = require('../../../src/utils/errors');

const PAGE = { page: 1, limit: 20 };

describe('taskService', () => {
  let services;
  let owner;
  let member;
  let outsider;
  let project;

  const newTask = (overrides = {}) => ({
    title: 'Task', description: '', status: 'todo', priority: 'medium', dueDate: null, assigneeId: null, ...overrides,
  });

  beforeEach(async () => {
    services = buildTestServices();
    const { authService, projectService } = services;
    owner = await authService.register({ email: 'o@example.com', password: 'Password123!', name: 'O' });
    member = await authService.register({ email: 'm@example.com', password: 'Password123!', name: 'M' });
    outsider = await authService.register({ email: 'x@example.com', password: 'Password123!', name: 'X' });
    project = await projectService.create(owner.id, { name: 'P', description: '' });
    await projectService.addMember(project.id, owner.id, member.id);
  });

  it('creates a task in a project', async () => {
    const task = await services.taskService.create(project.id, owner.id, newTask({ title: 'Ship it', priority: 'high' }));
    expect(task).toMatchObject({ projectId: project.id, title: 'Ship it', priority: 'high', status: 'todo', createdBy: owner.id });
  });

  it('allows creating a task already assigned to a member', async () => {
    const task = await services.taskService.create(project.id, owner.id, newTask({ assigneeId: member.id }));
    expect(task.assigneeId).toBe(member.id);
  });

  it('rejects assigning a task to a non-member', async () => {
    await expect(services.taskService.create(project.id, owner.id, newTask({ assigneeId: outsider.id })))
      .rejects.toBeInstanceOf(ValidationError);
  });

  it('prevents non-members from creating tasks', async () => {
    await expect(services.taskService.create(project.id, outsider.id, newTask()))
      .rejects.toBeInstanceOf(NotFoundError);
  });

  it('filters tasks by status and priority', async () => {
    const { taskService } = services;
    await taskService.create(project.id, owner.id, newTask({ title: 'a', status: 'todo', priority: 'high' }));
    await taskService.create(project.id, owner.id, newTask({ title: 'b', status: 'done', priority: 'high' }));
    await taskService.create(project.id, owner.id, newTask({ title: 'c', status: 'done', priority: 'low' }));

    const titles = async (filters) => (await taskService.list(project.id, owner.id, filters, PAGE)).data.map((t) => t.title);
    expect(await titles({})).toEqual(['a', 'b', 'c']);
    expect(await titles({ status: 'done' })).toEqual(['b', 'c']);
    expect(await titles({ priority: 'high' })).toEqual(['a', 'b']);
    expect(await titles({ status: 'done', priority: 'low' })).toEqual(['c']);
  });

  it('treats a task from another project as not found', async () => {
    const other = await services.projectService.create(owner.id, { name: 'Other', description: '' });
    const task = await services.taskService.create(other.id, owner.id, newTask());
    await expect(services.taskService.get(project.id, task.id, owner.id)).rejects.toThrow(new NotFoundError('Task not found'));
  });

  it('updates fields and validates a changed assignee', async () => {
    const { taskService } = services;
    const task = await taskService.create(project.id, owner.id, newTask());
    const updated = await taskService.update(project.id, task.id, member.id, { status: 'in_progress' });
    expect(updated.status).toBe('in_progress');

    await expect(taskService.update(project.id, task.id, owner.id, { assigneeId: outsider.id }))
      .rejects.toBeInstanceOf(ValidationError);
  });

  it('assigns and unassigns a task', async () => {
    const { taskService } = services;
    const task = await taskService.create(project.id, owner.id, newTask());
    expect((await taskService.assign(project.id, task.id, owner.id, member.id)).assigneeId).toBe(member.id);
    expect((await taskService.assign(project.id, task.id, owner.id, null)).assigneeId).toBeNull();
  });

  it('deletes a task together with its comments', async () => {
    const { taskService, commentService, store } = services;
    const task = await taskService.create(project.id, owner.id, newTask());
    await commentService.add(project.id, task.id, owner.id, { body: 'hi' });

    await taskService.remove(project.id, task.id, member.id);

    expect(await store.tasks.findById(task.id)).toBeNull();
    expect(await store.comments.count({ taskId: task.id })).toBe(0);
  });
});
