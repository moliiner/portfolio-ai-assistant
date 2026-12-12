import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import type { RateLimiter, RateLimitOptions } from './types.js';

export interface UpstashRateLimiterOptions extends RateLimitOptions {
  url: string;
  token: string;
}

/**
 * Rate limiter backed by Upstash Redis (HTTP-based, works in serverless).
 * The limit is shared by every instance of the function.
 */
export function createUpstashRateLimiter(options: UpstashRateLimiterOptions): RateLimiter {
  const ratelimit = new Ratelimit({
    redis: new Redis({ url: options.url, token: options.token }),
    limiter: Ratelimit.slidingWindow(options.maxRequests, `${options.windowMs} ms`),
    prefix: 'portfolio-ai-assistant:ratelimit',
    analytics: false,
  });

  return {
    async limit(key) {
      const { success, remaining, reset } = await ratelimit.limit(key);
      return { success, remaining, resetAt: reset };
    },
  };
}
