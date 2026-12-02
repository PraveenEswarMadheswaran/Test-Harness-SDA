'use strict';

const request = require('supertest');
const { buildTestApp, registerAndLogin } = require('../helpers/testApp');

describe('Projects API', () => {
  let app;
  let owner;
  let other;

  beforeEach(async () => {
    ({ app } = buildTestApp());
    owner = await registerAndLogin(app);
    other = await registerAndLogin(app);
  });

  const createProject = (session, body = { name: 'Apollo', description: 'Moon' }) =>
    request(app).post('/api/projects').set(session.auth).send(body);

  it('creates a project (201)', async () => {
    const res = await createProject(owner);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Apollo', description: 'Moon', ownerId: owner.user.id });
  });

  it('validates the project name', async () => {
    const res = await createProject(owner, { name: '   ' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'name', message: 'must be at least 1 characters' }]);
  });

  it('lists the caller’s projects with pagination metadata', async () => {
    for (let i = 1; i <= 3; i += 1) await createProject(owner, { name: `P${i}` });
    await createProject(other, { name: 'Not mine' });

    const res = await request(app).get('/api/projects?page=2&limit=2').set(owner.auth);
    expect(res.status).toBe(200);
    expect(res.body.data.map((p) => p.name)).toEqual(['P3']);
    expect(res.body.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('rejects a limit above 100', async () => {
    const res = await request(app).get('/api/projects?limit=500').set(owner.auth);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toEqual({ field: 'limit', message: 'must be at most 100' });
  });

  it('gets a project by id, and hides it from other users', async () => {
    const { body } = await createProject(owner);
    const mine = await request(app).get(`/api/projects/${body.data.id}`).set(owner.auth);
    const theirs = await request(app).get(`/api/projects/${body.data.id}`).set(other.auth);

    expect(mine.status).toBe(200);
    expect(mine.body.data.id).toBe(body.data.id);
    expect(theirs.status).toBe(404);
  });

  it('updates a project with PATCH', async () => {
    const { body } = await createProject(owner);
    const res = await request(app).patch(`/api/projects/${body.data.id}`).set(owner.auth).send({ description: 'Mars' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Apollo', description: 'Mars' });
  });

  it('rejects an empty PATCH body', async () => {
    const { body } = await createProject(owner);
    const res = await request(app).patch(`/api/projects/${body.data.id}`).set(owner.auth).send({});
    expect(res.status).toBe(400);
  });

  it('deletes a project (204) and then returns 404', async () => {
    const { body } = await createProject(owner);
    const del = await request(app).delete(`/api/projects/${body.data.id}`).set(owner.auth);
    expect(del.status).toBe(204);
    expect((await request(app).get(`/api/projects/${body.data.id}`).set(owner.auth)).status).toBe(404);
  });

  it('adds a member, who can then read but not modify the project', async () => {
    const { body } = await createProject(owner);
    const projectUrl = `/api/projects/${body.data.id}`;

    const add = await request(app).post(`${projectUrl}/members`).set(owner.auth).send({ userId: other.user.id });
    expect(add.status).toBe(200);
    expect(add.body.data.members).toEqual([owner.user.id, other.user.id]);

    expect((await request(app).get(projectUrl).set(other.auth)).status).toBe(200);
    const patch = await request(app).patch(projectUrl).set(other.auth).send({ name: 'Hijacked' });
    expect(patch.status).toBe(403);
    expect(patch.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 404 when adding an unknown user as a member', async () => {
    const { body } = await createProject(owner);
    const res = await request(app).post(`/api/projects/${body.data.id}/members`).set(owner.auth).send({ userId: 'nope' });
    expect(res.status).toBe(404);
  });
});
