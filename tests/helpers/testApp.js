'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const { loadConfig } = require('../../src/config');
const { createLogger } = require('../../src/logger');
const { createStore } = require('../../src/store');
const { createServices } = require('../../src/services');

const TEST_JWT_SECRET = 'test-only-jwt-secret';
const DEFAULT_PASSWORD = 'Password123!';

function buildTestConfig(overrides = {}) {
  return loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET, ...overrides });
}

/** A fresh, isolated app + store for each test file (or test). */
function buildTestApp() {
  const config = buildTestConfig();
  const store = createStore();
  const logger = createLogger({ level: 'silent' });
  return { app: createApp({ config, store, logger }), config, store };
}

/** Fresh services over a fresh store, for unit tests. */
function buildTestServices() {
  const config = buildTestConfig();
  const store = createStore();
  return { ...createServices({ store, config }), store, config };
}

let emailCounter = 0;
function uniqueEmail(prefix = 'user') {
  emailCounter += 1;
  return `${prefix}${emailCounter}@example.com`;
}

/** Register + login through the API; returns the user, token and an auth header object. */
async function registerAndLogin(app, { email = uniqueEmail(), password = DEFAULT_PASSWORD, name = 'Test User' } = {}) {
  const registerRes = await request(app).post('/api/auth/register').send({ email, password, name });
  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  const token = loginRes.body.data.token;
  return { user: registerRes.body.data, token, auth: { Authorization: `Bearer ${token}` } };
}

module.exports = {
  TEST_JWT_SECRET,
  DEFAULT_PASSWORD,
  buildTestConfig,
  buildTestApp,
  buildTestServices,
  uniqueEmail,
  registerAndLogin,
};
