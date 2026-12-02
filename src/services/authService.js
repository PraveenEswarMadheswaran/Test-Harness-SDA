'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ConflictError, UnauthorizedError } = require('../utils/errors');
const { DuplicateKeyError } = require('../store');

const JWT_ALGORITHM = 'HS256';

/** Strip sensitive fields before a user leaves the service layer. */
function toPublicUser(user) {
  return { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt };
}

function createAuthService({ store, config }) {
  // Lazily computed hash used to keep login timing constant for unknown emails.
  let dummyHashPromise;
  const getDummyHash = () => {
    dummyHashPromise ??= bcrypt.hash('timing-equaliser-not-a-real-password', config.bcryptRounds);
    return dummyHashPromise;
  };

  async function register({ email, password, name }) {
    const normalizedEmail = email.toLowerCase();
    if (await store.users.findOne({ email: normalizedEmail })) {
      throw new ConflictError('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const now = new Date().toISOString();
    try {
      const user = await store.users.insert({
        email: normalizedEmail, name, passwordHash, createdAt: now, updatedAt: now,
      });
      return toPublicUser(user);
    } catch (err) {
      // Covers the race where two registrations for the same email interleave.
      if (err instanceof DuplicateKeyError) throw new ConflictError('Email is already registered');
      throw err;
    }
  }

  async function login({ email, password }) {
    const user = await store.users.findOne({ email: email.toLowerCase() });
    // Always run a bcrypt comparison so response time doesn't reveal whether the email exists.
    const hash = user ? user.passwordHash : await getDummyHash();
    const passwordMatches = await bcrypt.compare(password, hash);
    if (!user || !passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = jwt.sign({ sub: user.id, email: user.email }, config.jwtSecret, {
      algorithm: JWT_ALGORITHM,
      expiresIn: config.jwtExpiresInSeconds,
    });
    return {
      token,
      tokenType: 'Bearer',
      expiresIn: config.jwtExpiresInSeconds,
      user: toPublicUser(user),
    };
  }

  /** Verify a JWT and return its payload, or throw UnauthorizedError. */
  function verifyToken(token) {
    try {
      // Pinning the algorithm prevents "alg: none" and algorithm-confusion attacks.
      return jwt.verify(token, config.jwtSecret, { algorithms: [JWT_ALGORITHM] });
    } catch (err) {
      if (err.name === 'TokenExpiredError') throw new UnauthorizedError('Token has expired');
      throw new UnauthorizedError('Invalid token');
    }
  }

  async function getUserById(id) {
    const user = await store.users.findById(id);
    return user ? toPublicUser(user) : null;
  }

  return { register, login, verifyToken, getUserById };
}

module.exports = { createAuthService, toPublicUser };
