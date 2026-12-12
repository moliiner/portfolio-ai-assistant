import type { RateLimiter, RateLimitOptions, RateLimitResult } from './types.js';

export interface MemoryRateLimiterOptions extends RateLimitOptions {
  /** Upper bound on tracked keys, so a flood of distinct IPs cannot exhaust memory. Default 10,000. */
  maxKeys?: number;
  /** Injected for tests. */
  now?: () => number;
}

/**
 * Sliding-window-log rate limiter kept in process memory.
 *
 * Exact (no window-boundary bursts) and dependency-free. On serverless
 * platforms each instance has its own memory, so the effective limit is
 * per instance — good enough for local development and low traffic. Set the
 * Upstash env vars to share the limit across instances.
 */
export function createMemoryRateLimiter(options: MemoryRateLimiterOptions): RateLimiter {
  const { maxRequests, windowMs, maxKeys = 10_000, now = Date.now } = options;
  // Map preserves insertion order, which we use as a cheap LRU: a key is
  // re-inserted on every hit, so the first key is the least recently used.
  const hits = new Map<string, number[]>();

  return {
    limit(key: string): Promise<RateLimitResult> {
      const time = now();
      const windowStart = time - windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > windowStart);

      const success = recent.length < maxRequests;
      if (success) recent.push(time);

      hits.delete(key);
      hits.set(key, recent);
      if (hits.size > maxKeys) {
        const oldest = hits.keys().next().value;
        if (oldest !== undefined) hits.delete(oldest);
      }

      // A slot frees up when the oldest hit in the window expires.
      const oldestHit = recent[0] ?? time;
      return Promise.resolve({
        success,
        remaining: Math.max(0, maxRequests - recent.length),
        resetAt: oldestHit + windowMs,
      });
    },
  };
}
