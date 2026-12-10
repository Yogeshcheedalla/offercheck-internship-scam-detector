// The module builds one frozen config at import time, so the environment has to be valid first.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'a'.repeat(20);
const { loadConfig } = require('../src/config');

const base = { NODE_ENV: 'test', JWT_SECRET: 'a'.repeat(20) };

describe('loadConfig', () => {
  test('applies defaults', () => {
    const cfg = loadConfig(base);
    expect(cfg.PORT).toBe(4000);
    expect(cfg.JWT_EXPIRES_IN).toBe('7d');
    expect(cfg.RATE_LIMIT_ENABLED).toBe(true);
    expect(cfg.RATE_LIMIT_AUTH_MAX).toBe(10);
    expect(cfg.BODY_LIMIT).toBe('100kb');
  });
  test('rejects a short JWT secret and names the variable', () => {
    expect(() => loadConfig({ ...base, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });
  test('requires MONGO_URI outside tests', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production' })).toThrow(/MONGO_URI/);
    expect(loadConfig({ ...base, NODE_ENV: 'production', MONGO_URI: 'mongodb://x/y' }).MONGO_URI).toBe('mongodb://x/y');
  });
  test('parses booleans correctly, so "false" is not truthy', () => {
    expect(loadConfig({ ...base, RATE_LIMIT_ENABLED: 'false' }).RATE_LIMIT_ENABLED).toBe(false);
    expect(loadConfig({ ...base, RATE_LIMIT_ENABLED: 'true' }).RATE_LIMIT_ENABLED).toBe(true);
    expect(() => loadConfig({ ...base, RATE_LIMIT_ENABLED: 'yes' })).toThrow(/RATE_LIMIT_ENABLED/);
  });
  test('rejects an out of range port', () => {
    expect(() => loadConfig({ ...base, PORT: '70000' })).toThrow(/PORT/);
  });
  test('the returned config is frozen', () => {
    const cfg = loadConfig(base);
    expect(Object.isFrozen(cfg)).toBe(true);
  });
});
