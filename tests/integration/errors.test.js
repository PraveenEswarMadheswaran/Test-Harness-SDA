'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const { createStore } = require('../../src/store');
const { createLogger } = require('../../src/logger');
const { buildTestApp, buildTestConfig, registerAndLogin } = require('../helpers/testApp');

describe('Global error handling', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Route GET /does-not-exist not found',
      requestId: expect.any(String),
    });
  });

  it('returns 400 for malformed JSON bodies', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns 400 when the JSON body is not an object', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/register').send([1, 2, 3]);
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: '(root)', message: 'must be a JSON object' }]);
  });

  it('returns 413 for oversized bodies', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/register').send({ name: 'x'.repeat(200 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns a generic 500 for unexpected errors and logs the details', async () => {
    const lines = [];
    const logger = createLogger({ level: 'error', stream: { write: (chunk) => lines.push(JSON.parse(chunk)) } });
    const store = createStore();
    const app = createApp({ config: buildTestConfig(), store, logger });
    const session = await registerAndLogin(app);

    store.projects.find = async () => { throw new Error('database exploded'); };
    const res = await request(app).get('/api/projects').set(session.auth);

    expect(res.status).toBe(500);
    expect(res.body.error).toMatchObject({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
    expect(JSON.stringify(res.body)).not.toContain('database exploded');
    expect(lines).toEqual([expect.objectContaining({ level: 'error', message: 'Unhandled error' })]);
    expect(lines[0].err.message).toBe('database exploded');
  });

  it('does not expose the X-Powered-By header', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
