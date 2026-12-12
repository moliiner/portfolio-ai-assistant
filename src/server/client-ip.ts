import { createHash } from 'node:crypto';

/**
 * Best-effort client IP from proxy headers. On Vercel, `x-forwarded-for` is set
 * by the platform and its first entry is the client; elsewhere it may be absent.
 */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * One-way, salted hash of an IP. Used as the rate-limit key and in logs so the
 * raw IP is never stored. Truncated: enough to tell visitors apart, too short
 * to be useful as a long-term identifier.
 */
export function hashIp(ip: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 16);
}
