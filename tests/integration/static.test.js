'use strict';

const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { buildTestApp } = require('../helpers/testApp');

const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

describe('Static frontend', () => {
  let app;

  beforeAll(() => {
    ({ app } = buildTestApp());
  });

  it('GET / returns the HTML page', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('<title>TaskFlow</title>');
  });

  it('the page references its stylesheet and script', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('href="styles.css"');
    expect(res.text).toContain('src="app.js"');
  });

  it('the page contains the account, projects, tasks and health sections', async () => {
    const res = await request(app).get('/');
    for (const id of ['register-form', 'login-form', 'projects-section', 'tasks-section', 'health-live', 'health-ready']) {
      expect(res.text).toContain(`id="${id}"`);
    }
  });

  it('serves styles.css as CSS', async () => {
    const res = await request(app).get('/styles.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text.length).toBeGreaterThan(0);
  });

  it('serves app.js as JavaScript', async () => {
    const res = await request(app).get('/app.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('/api/auth/login');
  });

  it('does not change API behaviour: unknown paths still return the JSON 404', async () => {
    const res = await request(app).get('/missing.html');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('does not serve files outside public/', async () => {
    const res = await request(app).get('/..%2Fpackage.json');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('"dependencies"');
  });

  it('the frontend never uses web storage for the token', () => {
    const source = fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'), 'utf8');
    expect(source).not.toMatch(/\b(localStorage|sessionStorage)\s*[.[]/);
  });
});
