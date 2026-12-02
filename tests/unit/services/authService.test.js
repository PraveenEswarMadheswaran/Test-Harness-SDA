'use strict';

const jwt = require('jsonwebtoken');
const { buildTestServices, TEST_JWT_SECRET } = require('../../helpers/testApp');
const { ConflictError, UnauthorizedError } = require('../../../src/utils/errors');

describe('authService', () => {
  let authService;
  let store;

  const credentials = { email: 'Alice@Example.com', password: 'Password123!', name: 'Alice' };

  beforeEach(() => {
    ({ authService, store } = buildTestServices());
  });

  describe('register', () => {
    it('creates a user with a normalised email and hashed password', async () => {
      const user = await authService.register(credentials);

      expect(user).toEqual({ id: expect.any(String), email: 'alice@example.com', name: 'Alice', createdAt: expect.any(String) });
      expect(user).not.toHaveProperty('passwordHash');

      const stored = await store.users.findById(user.id);
      expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(stored.passwordHash).not.toContain(credentials.password);
    });

    it('rejects a duplicate email regardless of case', async () => {
      await authService.register(credentials);
      await expect(authService.register({ ...credentials, email: 'ALICE@example.com' }))
        .rejects.toBeInstanceOf(ConflictError);
    });

    it('maps a store-level duplicate key race to ConflictError', async () => {
      // Simulate two concurrent registrations passing the pre-check at the same time.
      const results = await Promise.allSettled([
        authService.register(credentials),
        authService.register(credentials),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.find((r) => r.status === 'rejected').reason).toBeInstanceOf(ConflictError);
    });

    it('rethrows unexpected store errors', async () => {
      store.users.insert = jest.fn().mockRejectedValue(new Error('disk full'));
      await expect(authService.register(credentials)).rejects.toThrow('disk full');
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await authService.register(credentials);
    });

    it('returns a signed JWT that expires in one hour', async () => {
      const result = await authService.login({ email: 'alice@example.com', password: credentials.password });

      expect(result).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600, user: { email: 'alice@example.com' } });
      const payload = jwt.verify(result.token, TEST_JWT_SECRET);
      expect(payload.sub).toBe(result.user.id);
      expect(payload.exp - payload.iat).toBe(3600);
    });

    it('rejects a wrong password', async () => {
      await expect(authService.login({ email: credentials.email, password: 'WrongPass1!' }))
        .rejects.toThrow(new UnauthorizedError('Invalid email or password'));
    });

    it('rejects an unknown email with the same message', async () => {
      await expect(authService.login({ email: 'nobody@example.com', password: 'whatever1' }))
        .rejects.toThrow(new UnauthorizedError('Invalid email or password'));
    });
  });

  describe('verifyToken', () => {
    it('returns the payload for a valid token', async () => {
      await authService.register(credentials);
      const { token, user } = await authService.login(credentials);
      expect(authService.verifyToken(token).sub).toBe(user.id);
    });

    it('rejects an expired token', () => {
      const token = jwt.sign({ sub: 'u1' }, TEST_JWT_SECRET, { expiresIn: -10 });
      expect(() => authService.verifyToken(token)).toThrow('Token has expired');
    });

    it('rejects a token signed with another secret', () => {
      const token = jwt.sign({ sub: 'u1' }, 'some-other-secret');
      expect(() => authService.verifyToken(token)).toThrow('Invalid token');
    });

    it('rejects an unsigned ("alg: none") token', () => {
      const token = jwt.sign({ sub: 'u1' }, null, { algorithm: 'none' });
      expect(() => authService.verifyToken(token)).toThrow('Invalid token');
    });
  });

  describe('getUserById', () => {
    it('returns the public user or null', async () => {
      const user = await authService.register(credentials);
      expect(await authService.getUserById(user.id)).toEqual(user);
      expect(await authService.getUserById('missing')).toBeNull();
    });
  });
});
