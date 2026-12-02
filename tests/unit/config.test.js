'use strict';

const { loadConfig, DEV_ONLY_JWT_SECRET } = require('../../src/config');

describe('config.loadConfig', () => {
  it('applies defaults when no variables are set', () => {
    const config = loadConfig({});
    expect(config).toMatchObject({
      port: 3000,
      nodeEnv: 'development',
      isProduction: false,
      logLevel: 'info',
      jwtExpiresInSeconds: 3600,
      bcryptRounds: 10,
    });
  });

  it('reads values from the environment', () => {
    const config = loadConfig({ PORT: '8080', NODE_ENV: 'staging', LOG_LEVEL: 'DEBUG', JWT_SECRET: 's3cret' });
    expect(config.port).toBe(8080);
    expect(config.nodeEnv).toBe('staging');
    expect(config.logLevel).toBe('debug');
    expect(config.jwtSecret).toBe('s3cret');
    expect(config.usingDevJwtSecret).toBe(false);
  });

  it('falls back to the dev-only JWT secret outside production', () => {
    const config = loadConfig({ NODE_ENV: 'development' });
    expect(config.jwtSecret).toBe(DEV_ONLY_JWT_SECRET);
    expect(config.usingDevJwtSecret).toBe(true);
  });

  it('refuses to start in production without JWT_SECRET', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
  });

  it('defaults to silent logging and cheap hashing under test', () => {
    const config = loadConfig({ NODE_ENV: 'test' });
    expect(config.logLevel).toBe('silent');
    expect(config.bcryptRounds).toBe(4);
  });

  it.each(['0', '70000', 'abc', '3.5'])('rejects invalid PORT %s', (port) => {
    expect(() => loadConfig({ PORT: port })).toThrow(/Invalid PORT/);
  });

  it('rejects an unknown LOG_LEVEL', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'verbose' })).toThrow(/Invalid LOG_LEVEL/);
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(loadConfig({}))).toBe(true);
  });
});
