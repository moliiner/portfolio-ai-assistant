import { createMemoryRateLimiter } from './memory.js';
import type { RateLimiter, RateLimitOptions } from './types.js';
import { createUpstashRateLimiter } from './upstash.js';

export type { RateLimiter, RateLimitResult } from './types.js';
export { createMemoryRateLimiter } from './memory.js';

export interface RateLimiterEnv {
  UPSTASH_REDIS_REST_URL?: string | undefined;
  UPSTASH_REDIS_REST_TOKEN?: string | undefined;
  KV_REST_API_URL?: string | undefined;
  KV_REST_API_TOKEN?: string | undefined;
}

/** Returns the Redis REST credentials if a complete pair is configured. */
export function upstashCredentials(env: RateLimiterEnv): { url: string; token: string } | null {
  // Upstash's own names first, then the names Vercel's Upstash integration injects.
  // (Never the read-only token: the limiter has to write.)
  const pairs = [
    [env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN],
    [env.KV_REST_API_URL, env.KV_REST_API_TOKEN],
  ];
  for (const [url, token] of pairs) {
    if (url?.trim() && token?.trim()) return { url: url.trim(), token: token.trim() };
  }
  return null;
}

/**
 * Picks the backend from the environment: Upstash Redis when a URL + token
 * pair is set, otherwise the in-memory limiter.
 */
export function createRateLimiter(
  options: RateLimitOptions,
  env: RateLimiterEnv,
): { limiter: RateLimiter; backend: 'upstash' | 'memory' } {
  const credentials = upstashCredentials(env);
  if (credentials) {
    const { url, token } = credentials;
    return { limiter: createUpstashRateLimiter({ ...options, url, token }), backend: 'upstash' };
  }
  return { limiter: createMemoryRateLimiter(options), backend: 'memory' };
}
