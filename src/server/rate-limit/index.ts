import { createMemoryRateLimiter } from './memory.js';
import type { RateLimiter, RateLimitOptions } from './types.js';
import { createUpstashRateLimiter } from './upstash.js';

export type { RateLimiter, RateLimitResult } from './types.js';
export { createMemoryRateLimiter } from './memory.js';

export interface RateLimiterEnv {
  UPSTASH_REDIS_REST_URL?: string | undefined;
  UPSTASH_REDIS_REST_TOKEN?: string | undefined;
}

/**
 * Picks the backend from the environment: Upstash Redis when both variables
 * are set, otherwise the in-memory limiter.
 */
export function createRateLimiter(
  options: RateLimitOptions,
  env: RateLimiterEnv,
): { limiter: RateLimiter; backend: 'upstash' | 'memory' } {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    return { limiter: createUpstashRateLimiter({ ...options, url, token }), backend: 'upstash' };
  }
  return { limiter: createMemoryRateLimiter(options), backend: 'memory' };
}
