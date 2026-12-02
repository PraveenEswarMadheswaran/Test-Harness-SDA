'use strict';

const request = require('supertest');
const { buildTestApp } = require('../helpers/testApp');

describe('Health endpoints', () => {
  it('GET /health returns 200 with status ok', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', uptimeSeconds: expect.any(Number) });
  });

  it('GET /ready returns 200 when the store is ready', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ready', checks: { store: 'ok' } });
  });

  it('GET /ready returns 503 when the store is unavailable', async () => {
    const { app, store } = buildTestApp();
    store.isReady = async () => { throw new Error('connection refused'); };
    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'not_ready', checks: { store: 'unavailable' } });
  });

  it('GET /ready returns 503 while shutting down, but /health stays 200', async () => {
    const { app } = buildTestApp();
    app.locals.shuttingDown = true;
    expect((await request(app).get('/ready')).status).toBe(503);
    expect((await request(app).get('/health')).status).toBe(200);
  });

  it('echoes a valid X-Request-Id and generates one otherwise', async () => {
    const { app } = buildTestApp();
    const echoed = await request(app).get('/health').set('X-Request-Id', 'abc-123');
    expect(echoed.headers['x-request-id']).toBe('abc-123');

    const generated = await request(app).get('/health').set('X-Request-Id', 'bad id with spaces & symbols!');
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
