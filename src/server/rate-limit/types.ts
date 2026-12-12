export interface RateLimitResult {
  /** `true` when the request may proceed. */
  success: boolean;
  /** Requests left in the current window (0 when blocked). */
  remaining: number;
  /** Unix time in milliseconds when the visitor can try again. */
  resetAt: number;
}

export interface RateLimiter {
  /** Records one request for `key` and reports whether it is within the limit. */
  limit(key: string): Promise<RateLimitResult>;
}

export interface RateLimitOptions {
  /** Maximum requests per window. */
  maxRequests: number;
  /** Window length in milliseconds. */
  windowMs: number;
}
