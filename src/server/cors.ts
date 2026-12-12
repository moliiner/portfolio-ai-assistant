/**
 * CORS policy for the API.
 *
 * A request is allowed when its `Origin` is either one of the site's
 * `allowedOrigins` or the API's own origin (the demo page served from the same
 * deployment). Requests without an `Origin` header are rejected: browsers
 * send one on every POST, and scripts such as `npm run eval` set it explicitly.
 * (`GET /api/site` serves public settings, so it also accepts same-origin
 * requests, which browsers send without `Origin`.)
 *
 * CORS only stops *browsers* on other websites from using the API; it is not
 * authentication. Abuse from non-browser clients is handled by rate limiting.
 */

export interface CorsInput {
  /** Value of the `Origin` request header, if any. */
  origin: string | null;
  /** Value of the `Host` request header (used to detect same-origin requests). */
  host: string | null;
  allowedOrigins: readonly string[];
  /** Methods to advertise on preflight responses. */
  methods?: readonly string[];
}

export type CorsDecision =
  | { allowed: true; headers: Record<string, string> }
  | { allowed: false; headers: Record<string, string> };

export function isOriginAllowed({ origin, host, allowedOrigins }: CorsInput): boolean {
  if (!origin || origin === 'null') return false;
  if (allowedOrigins.includes(origin)) return true;
  return host !== null && isSameOrigin(origin, host);
}

export function resolveCors(input: CorsInput): CorsDecision {
  // `Vary: Origin` is always set so shared caches never serve one origin's
  // CORS headers to another.
  const base = { Vary: 'Origin' };
  if (!isOriginAllowed(input)) return { allowed: false, headers: base };

  return {
    allowed: true,
    headers: {
      ...base,
      'Access-Control-Allow-Origin': input.origin as string,
      'Access-Control-Allow-Methods': (input.methods ?? ['POST', 'OPTIONS']).join(', '),
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  };
}

function isSameOrigin(origin: string, host: string): boolean {
  try {
    return new URL(origin).host === host.toLowerCase();
  } catch {
    return false;
  }
}
