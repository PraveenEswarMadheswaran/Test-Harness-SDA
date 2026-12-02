'use strict';

const request = require('supertest');
const { buildTestApp, registerAndLogin } = require('../helpers/testApp');

describe('Comments API', () => {
  let app;
  let owner;
  let outsider;
  let commentsUrl;

  beforeEach(async () => {
    ({ app } = buildTestApp());
    owner = await registerAndLogin(app);
    outsider = await registerAndLogin(app);

    const project = await request(app).post('/api/projects').set(owner.auth).send({ name: 'P' });
    const projectId = project.body.data.id;
    const task = await request(app).post(`/api/projects/${projectId}/tasks`).set(owner.auth).send({ title: 'T' });
    commentsUrl = `/api/projects/${projectId}/tasks/${task.body.data.id}/comments`;
  });

  it('adds a comment (201)', async () => {
    const res = await request(app).post(commentsUrl).set(owner.auth).send({ body: '  First!  ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ body: 'First!', authorId: owner.user.id });
  });

  it('rejects an empty comment body', async () => {
    const res = await request(app).post(commentsUrl).set(owner.auth).send({ body: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('body');
  });

  it('lists comments with pagination', async () => {
    for (const body of ['one', 'two', 'three']) {
      await request(app).post(commentsUrl).set(owner.auth).send({ body });
    }
    const res = await request(app).get(`${commentsUrl}?limit=2`).set(owner.auth);
    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => c.body)).toEqual(['one', 'two']);
    expect(res.body.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
  });

  it('hides comments from users outside the project', async () => {
    expect((await request(app).get(commentsUrl).set(outsider.auth)).status).toBe(404);
    expect((await request(app).post(commentsUrl).set(outsider.auth).send({ body: 'hi' })).status).toBe(404);
  });
});
