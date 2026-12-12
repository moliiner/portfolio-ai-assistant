import { describe, expect, it } from 'vitest';
import { isOriginAllowed, resolveCors } from '../src/server/cors.js';

const allowedOrigins = ['https://portfolio.example.com', 'http://localhost:3000'];
const host = 'assistant.example.app';

describe('isOriginAllowed', () => {
  it('allows configured origins', () => {
    expect(isOriginAllowed({ origin: 'https://portfolio.example.com', host, allowedOrigins })).toBe(
      true,
    );
  });

  it('allows same-origin requests (the demo page on the API deployment)', () => {
    expect(isOriginAllowed({ origin: 'https://assistant.example.app', host, allowedOrigins })).toBe(
      true,
    );
  });

  it.each([
    ['another site', 'https://evil.example.com'],
    ['a different scheme', 'http://portfolio.example.com'],
    ['a different port', 'http://localhost:4000'],
    ['a subdomain', 'https://sub.portfolio.example.com'],
    ['a suffix trick', 'https://portfolio.example.com.evil.com'],
    ['the opaque "null" origin', 'null'],
    ['a missing Origin header', null],
  ])('rejects %s', (_case, origin) => {
    expect(isOriginAllowed({ origin, host, allowedOrigins })).toBe(false);
  });

  it('does not treat a malformed origin as same-origin', () => {
    expect(isOriginAllowed({ origin: 'not a url', host: 'not a url', allowedOrigins })).toBe(false);
  });
});

describe('resolveCors', () => {
  it('echoes the exact origin (never "*") with preflight headers', () => {
    const decision = resolveCors({ origin: 'http://localhost:3000', host, allowedOrigins });
    expect(decision).toEqual({
      allowed: true,
      headers: {
        Vary: 'Origin',
        'Access-Control-Allow-Origin': 'http://localhost:3000',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    });
  });

  it('advertises custom methods', () => {
    const decision = resolveCors({
      origin: 'http://localhost:3000',
      host,
      allowedOrigins,
      methods: ['GET', 'OPTIONS'],
    });
    expect(decision.headers['Access-Control-Allow-Methods']).toBe('GET, OPTIONS');
  });

  it('returns no Allow-Origin header for rejected origins, but still varies on Origin', () => {
    const decision = resolveCors({ origin: 'https://evil.example.com', host, allowedOrigins });
    expect(decision).toEqual({ allowed: false, headers: { Vary: 'Origin' } });
  });
});
