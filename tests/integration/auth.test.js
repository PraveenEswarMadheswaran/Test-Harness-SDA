'use strict';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const { buildTestApp, registerAndLogin, TEST_JWT_SECRET, DEFAULT_PASSWORD } = require('../helpers/testApp');

describe('Auth API', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildTestApp());
  });

  describe('POST /api/auth/register', () => {
    it('registers a user and never returns the password hash', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'new@example.com', password: DEFAULT_PASSWORD, name: 'New User' });

      expect(res.status).toBe(201);
      expect(res.body.data).toEqual({
        id: expect.any(String), email: 'new@example.com', name: 'New User', createdAt: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    });

    it('returns 400 with field-level details for invalid input', async () => {
      const res = await request(app).post('/api/auth/register').send({ email: 'bad', password: '123' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.map((d) => d.field)).toEqual(['email', 'password', 'name']);
    });

    it('returns 409 for an already registered email', async () => {
      const body = { email: 'dup@example.com', password: DEFAULT_PASSWORD, name: 'Dup' };
      await request(app).post('/api/auth/register').send(body);
      const res = await request(app).post('/api/auth/register').send(body);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
    });
  });

  describe('POST /api/auth/login', () => {
    it('returns a bearer token valid for one hour', async () => {
      await request(app).post('/api/auth/register').send({ email: 'l@example.com', password: DEFAULT_PASSWORD, name: 'L' });
      const res = await request(app).post('/api/auth/login').send({ email: 'L@example.com', password: DEFAULT_PASSWORD });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600, token: expect.any(String) });
    });

    it('returns 401 for bad credentials', async () => {
      await request(app).post('/api/auth/register').send({ email: 'l@example.com', password: DEFAULT_PASSWORD, name: 'L' });
      const res = await request(app).post('/api/auth/login').send({ email: 'l@example.com', password: 'wrong-password' });

      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({ code: 'UNAUTHORIZED', message: 'Invalid email or password' });
    });

    it('returns 400 when credentials are missing', async () => {
      const res = await request(app).post('/api/auth/login').send({});
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/auth/me and token handling', () => {
    it('returns the current user for a valid token', async () => {
      const { user, auth } = await registerAndLogin(app);
      const res = await request(app).get('/api/auth/me').set(auth);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(user);
    });

    it.each([
      ['no header', undefined],
      ['wrong scheme', 'Basic abc'],
      ['missing token', 'Bearer'],
      ['garbage token', 'Bearer not.a.jwt'],
    ])('returns 401 with %s', async (_label, header) => {
      const req = request(app).get('/api/auth/me');
      if (header) req.set('Authorization', header);
      const res = await req;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 for an expired token', async () => {
      const { user } = await registerAndLogin(app);
      const expired = jwt.sign({ sub: user.id }, TEST_JWT_SECRET, { expiresIn: -1 });
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Token has expired');
    });

    it('returns 401 when the token user no longer exists', async () => {
      const token = jwt.sign({ sub: 'deleted-user' }, TEST_JWT_SECRET, { expiresIn: 60 });
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('User no longer exists');
    });

    it('protects every /api route other than auth', async () => {
      const res = await request(app).get('/api/projects');
      expect(res.status).toBe(401);
    });
  });
});
