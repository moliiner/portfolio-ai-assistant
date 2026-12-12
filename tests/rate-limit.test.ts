import { describe, expect, it } from 'vitest';
import {
  createMemoryRateLimiter,
  createRateLimiter,
  upstashCredentials,
} from '../src/server/rate-limit/index.js';

const WINDOW = 60_000;

function setup(maxRequests = 3, maxKeys?: number) {
  let clock = 0;
  const limiter = createMemoryRateLimiter({
    maxRequests,
    windowMs: WINDOW,
    now: () => clock,
    ...(maxKeys ? { maxKeys } : {}),
  });
  return {
    limiter,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('memory rate limiter', () => {
  it('allows up to maxRequests in a window, then blocks', async () => {
    const { limiter } = setup(3);
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await limiter.limit('ip'));

    expect(results.map((r) => r.success)).toEqual([true, true, true, false]);
    expect(results.map((r) => r.remaining)).toEqual([2, 1, 0, 0]);
  });

  it('tracks keys independently', async () => {
    const { limiter } = setup(1);
    expect((await limiter.limit('a')).success).toBe(true);
    expect((await limiter.limit('b')).success).toBe(true);
    expect((await limiter.limit('a')).success).toBe(false);
  });

  it('slides the window: a slot frees up when the oldest hit expires', async () => {
    const { limiter, advance } = setup(2);
    await limiter.limit('ip'); // t = 0
    advance(30_000);
    await limiter.limit('ip'); // t = 30 s
    const blocked = await limiter.limit('ip');
    expect(blocked.success).toBe(false);
    expect(blocked.resetAt).toBe(WINDOW); // first hit expires at t = 60 s

    advance(WINDOW - 30_000); // t = 60 s
    expect((await limiter.limit('ip')).success).toBe(true);
    expect((await limiter.limit('ip')).success).toBe(false); // the t = 30 s hit is still in the window
  });

  it('does not count blocked requests against the visitor', async () => {
    const { limiter, advance } = setup(1);
    await limiter.limit('ip');
    for (let i = 0; i < 5; i++) await limiter.limit('ip');
    advance(WINDOW);
    expect((await limiter.limit('ip')).success).toBe(true);
  });

  it('evicts the least recently used key when maxKeys is exceeded', async () => {
    const { limiter } = setup(1, 2);
    await limiter.limit('a');
    await limiter.limit('b');
    await limiter.limit('c'); // evicts "a"
    expect((await limiter.limit('a')).success).toBe(true);
    expect((await limiter.limit('c')).success).toBe(false);
  });
});

describe('createRateLimiter', () => {
  const options = { maxRequests: 5, windowMs: WINDOW };

  it('falls back to memory when Upstash is not configured', () => {
    expect(createRateLimiter(options, {}).backend).toBe('memory');
    expect(
      createRateLimiter(options, { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io' }).backend,
    ).toBe('memory');
  });

  it('accepts the variable names injected by the Vercel Upstash integration', () => {
    expect(
      upstashCredentials({ KV_REST_API_URL: 'https://kv.upstash.io', KV_REST_API_TOKEN: 'kv' }),
    ).toEqual({ url: 'https://kv.upstash.io', token: 'kv' });
    expect(
      createRateLimiter(options, {
        KV_REST_API_URL: 'https://kv.upstash.io',
        KV_REST_API_TOKEN: 'kv',
      }).backend,
    ).toBe('upstash');
  });

  it('prefers the UPSTASH_* pair and never mixes pairs', () => {
    expect(
      upstashCredentials({
        UPSTASH_REDIS_REST_URL: 'https://a.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'a',
        KV_REST_API_URL: 'https://b.upstash.io',
        KV_REST_API_TOKEN: 'b',
      }),
    ).toEqual({ url: 'https://a.upstash.io', token: 'a' });
    expect(
      upstashCredentials({
        UPSTASH_REDIS_REST_URL: 'https://a.upstash.io',
        KV_REST_API_TOKEN: 'b',
      }),
    ).toBeNull();
  });

  it('uses Upstash when both variables are set', () => {
    const { backend } = createRateLimiter(options, {
      UPSTASH_REDIS_REST_URL: 'https://x.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'token',
    });
    expect(backend).toBe('upstash');
  });
});
