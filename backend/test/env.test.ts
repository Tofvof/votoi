import { afterEach, describe, expect, it } from 'vitest';
import { getConfig } from '../src/config/env.js';

const originalOrigin = process.env.FRONTEND_ORIGIN;
const originalNodeEnv = process.env.NODE_ENV;
const originalCookieSecure = process.env.COOKIE_SECURE;

afterEach(() => {
  process.env.FRONTEND_ORIGIN = originalOrigin;
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalCookieSecure === undefined) delete process.env.COOKIE_SECURE;
  else process.env.COOKIE_SECURE = originalCookieSecure;
});

describe('runtime security configuration', () => {
  it('enables secure refresh cookies by default in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.FRONTEND_ORIGIN = 'https://votoi.example';
    delete process.env.COOKIE_SECURE;

    expect(getConfig().COOKIE_SECURE).toBe(true);
  });

  it('rejects explicitly insecure refresh cookies in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.FRONTEND_ORIGIN = 'https://votoi.example';
    process.env.COOKIE_SECURE = 'false';

    expect(() => getConfig()).toThrow('COOKIE_SECURE must be true in production');
  });
});
