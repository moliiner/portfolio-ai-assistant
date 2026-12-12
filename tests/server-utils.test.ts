import { describe, expect, it } from 'vitest';
import { getClientIp, hashIp } from '../src/server/client-ip.js';
import { parseEnv } from '../src/server/env.js';

describe('getClientIp', () => {
  it('uses the first x-forwarded-for entry', () => {
    const headers = new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' });
    expect(getClientIp(headers)).toBe('203.0.113.7');
  });

  it('falls back to x-real-ip, then "unknown"', () => {
    expect(getClientIp(new Headers({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2');
    expect(getClientIp(new Headers())).toBe('unknown');
  });
});

describe('hashIp', () => {
  it('is stable for the same salt and never contains the raw IP', () => {
    const hash = hashIp('203.0.113.7', 'salt');
    expect(hash).toBe(hashIp('203.0.113.7', 'salt'));
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
    expect(hash).not.toContain('203');
  });

  it('changes with the salt', () => {
    expect(hashIp('203.0.113.7', 'a')).not.toBe(hashIp('203.0.113.7', 'b'));
  });
});

describe('parseEnv', () => {
  it('applies documented defaults', () => {
    expect(parseEnv({})).toEqual({
      CHAT_MAX_TOKENS: 400,
      CONTENT_CACHE_TTL_SECONDS: 600,
      RATE_LIMIT_MAX_REQUESTS: 20,
      RATE_LIMIT_WINDOW_SECONDS: 600,
      ANALYTICS_LOGGING: false,
    });
  });

  it('treats empty placeholders as unset and coerces numbers', () => {
    const env = parseEnv({ CHAT_MAX_TOKENS: '', RATE_LIMIT_MAX_REQUESTS: '5', IP_HASH_SALT: ' ' });
    expect(env.CHAT_MAX_TOKENS).toBe(400);
    expect(env.RATE_LIMIT_MAX_REQUESTS).toBe(5);
    expect(env.IP_HASH_SALT).toBeUndefined();
  });

  it('parses the logging flag', () => {
    expect(parseEnv({ ANALYTICS_LOGGING: 'TRUE' }).ANALYTICS_LOGGING).toBe(true);
    expect(parseEnv({ ANALYTICS_LOGGING: 'yes' }).ANALYTICS_LOGGING).toBe(false);
  });

  it.each([['abc'], ['-1'], ['1.5'], ['99999']])('rejects CHAT_MAX_TOKENS=%s', (value) => {
    expect(() => parseEnv({ CHAT_MAX_TOKENS: value })).toThrow();
  });
});
