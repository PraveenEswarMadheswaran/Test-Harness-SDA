'use strict';

const request = require('supertest');
const { buildTestApp, registerAndLogin } = require('../helpers/testApp');

describe('Tasks API', () => {
  let app;
  let owner;
  let member;
  let outsider;
  let tasksUrl;

  beforeEach(async () => {
    ({ app } = buildTestApp());
    owner = await registerAndLogin(app);
    member = await registerAndLogin(app);
    outsider = await registerAndLogin(app);

    const project = await request(app).post('/api/projects').set(owner.auth).send({ name: 'Board' });
    const projectId = project.body.data.id;
    await request(app).post(`/api/projects/${projectId}/members`).set(owner.auth).send({ userId: member.user.id });
    tasksUrl = `/api/projects/${projectId}/tasks`;
  });

  const createTask = (body, session = owner) => request(app).post(tasksUrl).set(session.auth).send(body);

  it('creates a task with defaults (201)', async () => {
    const res = await createTask({ title: 'Write README' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      title: 'Write README', status: 'todo', priority: 'medium', dueDate: null, assigneeId: null,
    });
  });

  it('returns clear 400 errors for invalid task fields', async () => {
    const res = await createTask({ title: '', status: 'blocked', priority: 'urgent', dueDate: 'tomorrow' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { field: 'title', message: 'must be at least 1 characters' },
      { field: 'status', message: 'must be one of: todo, in_progress, done' },
      { field: 'priority', message: 'must be one of: low, medium, high' },
      { field: 'dueDate', message: 'must be a valid ISO-8601 date' },
    ]);
  });

  it('lists tasks filtered by status and priority', async () => {
    await createTask({ title: 'A', status: 'todo', priority: 'high' });
    await createTask({ title: 'B', status: 'done', priority: 'high' });
    await createTask({ title: 'C', status: 'done', priority: 'low' });

    const byStatus = await request(app).get(`${tasksUrl}?status=done`).set(owner.auth);
    expect(byStatus.body.data.map((t) => t.title)).toEqual(['B', 'C']);

    const both = await request(app).get(`${tasksUrl}?status=done&priority=high`).set(member.auth);
    expect(both.body.data.map((t) => t.title)).toEqual(['B']);
    expect(both.body.pagination.total).toBe(1);
  });

  it('rejects invalid filter values', async () => {
    const res = await request(app).get(`${tasksUrl}?status=archived`).set(owner.auth);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('status');
  });

  it('paginates the task list', async () => {
    for (let i = 1; i <= 5; i += 1) await createTask({ title: `T${i}` });
    const res = await request(app).get(`${tasksUrl}?page=3&limit=2`).set(owner.auth);
    expect(res.body.data.map((t) => t.title)).toEqual(['T5']);
    expect(res.body.pagination).toEqual({ page: 3, limit: 2, total: 5, totalPages: 3 });
  });

  it('gets, updates and deletes a task', async () => {
    const { body } = await createTask({ title: 'Original' });
    const taskUrl = `${tasksUrl}/${body.data.id}`;

    expect((await request(app).get(taskUrl).set(member.auth)).body.data.title).toBe('Original');

    const patch = await request(app).patch(taskUrl).set(member.auth).send({ status: 'in_progress', title: 'Renamed' });
    expect(patch.status).toBe(200);
    expect(patch.body.data).toMatchObject({ status: 'in_progress', title: 'Renamed' });

    expect((await request(app).delete(taskUrl).set(owner.auth)).status).toBe(204);
    expect((await request(app).get(taskUrl).set(owner.auth)).status).toBe(404);
  });

  it('assigns a task to a project member and unassigns it', async () => {
    const { body } = await createTask({ title: 'Assign me' });
    const assigneeUrl = `${tasksUrl}/${body.data.id}/assignee`;

    const assigned = await request(app).put(assigneeUrl).set(owner.auth).send({ assigneeId: member.user.id });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.assigneeId).toBe(member.user.id);

    const unassigned = await request(app).put(assigneeUrl).set(owner.auth).send({ assigneeId: null });
    expect(unassigned.body.data.assigneeId).toBeNull();
  });

  it('refuses to assign a task to a user outside the project', async () => {
    const { body } = await createTask({ title: 'Assign me' });
    const res = await request(app)
      .put(`${tasksUrl}/${body.data.id}/assignee`)
      .set(owner.auth)
      .send({ assigneeId: outsider.user.id });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'assigneeId', message: 'must be a member of the project' }]);
  });

  it('requires assigneeId in the assign request body', async () => {
    const { body } = await createTask({ title: 'Assign me' });
    const res = await request(app).put(`${tasksUrl}/${body.data.id}/assignee`).set(owner.auth).send({});
    expect(res.status).toBe(400);
  });

  it('hides tasks from users outside the project', async () => {
    const { body } = await createTask({ title: 'Secret' });
    expect((await request(app).get(tasksUrl).set(outsider.auth)).status).toBe(404);
    expect((await request(app).get(`${tasksUrl}/${body.data.id}`).set(outsider.auth)).status).toBe(404);
    expect((await createTask({ title: 'Intruder' }, outsider)).status).toBe(404);
  });

  it('returns 404 for an unknown task id', async () => {
    const res = await request(app).get(`${tasksUrl}/does-not-exist`).set(owner.auth);
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Task not found');
  });
});
