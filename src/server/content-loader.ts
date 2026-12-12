import { validatePortfolioContent, type PortfolioContent } from '../shared/content-schema.js';
import type { SiteConfig } from './site-schema.js';

/** Thrown when there is no valid content at all (first fetch failed and nothing is cached). */
export class ContentUnavailableError extends Error {
  override name = 'ContentUnavailableError';
}

export interface ContentLoaderOptions {
  /** How long fetched content is considered fresh. */
  ttlMs: number;
  /** Abort the fetch after this many milliseconds. Default 5 s. */
  timeoutMs?: number;
  /** Reject responses larger than this. Default 256 KB — far more than any portfolio needs. */
  maxBytes?: number;
  /** Injected for tests. */
  fetchFn?: typeof fetch;
  /** Injected for tests. */
  now?: () => number;
  /** After a failed refresh, keep serving stale content this long before retrying. Default 30 s. */
  retryAfterErrorMs?: number;
  /** Called when a refresh fails but stale content is served instead. */
  onStale?: (siteId: string, error: unknown) => void;
}

interface CacheEntry {
  content: PortfolioContent;
  expiresAt: number;
}

export interface ContentLoader {
  /** Returns validated content for a site, from cache when fresh. */
  get(site: Pick<SiteConfig, 'id' | 'content'>): Promise<PortfolioContent>;
  /** Clears the cache (tests, or an admin "reload" hook). */
  clear(): void;
}

/**
 * Creates an in-memory content loader.
 *
 * Behaviour:
 * - Fresh cache entry → returned without any network call.
 * - Expired or missing → fetched, validated with zod, cached.
 * - Fetch or validation fails → the last valid version is served ("stale-if-error").
 *   Only when there has never been a valid version does it throw.
 * - Concurrent requests for the same site share one in-flight fetch.
 *
 * Serverless instances are short-lived, so this cache is per instance; that is
 * fine because the content changes rarely and the fetch is cheap.
 */
export function createContentLoader(options: ContentLoaderOptions): ContentLoader {
  const {
    ttlMs,
    timeoutMs = 5_000,
    maxBytes = 256_000,
    fetchFn = fetch,
    now = Date.now,
    retryAfterErrorMs = 30_000,
    onStale,
  } = options;

  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<PortfolioContent>>();

  async function fetchContent(url: string): Promise<PortfolioContent> {
    const response = await fetchFn(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Content request failed with HTTP ${response.status}`);
    }
    const body = await response.text();
    if (body.length > maxBytes) {
      throw new Error(`Content is larger than ${maxBytes} bytes`);
    }
    return parseContent(JSON.parse(body));
  }

  function parseContent(raw: unknown): PortfolioContent {
    const result = validatePortfolioContent(raw);
    if (!result.success) {
      throw new Error(`Content does not match the schema: ${result.issues.join('; ')}`);
    }
    return result.data;
  }

  async function refresh(site: Pick<SiteConfig, 'id' | 'content'>): Promise<PortfolioContent> {
    const content =
      'url' in site.content
        ? await fetchContent(site.content.url)
        : parseContent(site.content.inline);
    cache.set(site.id, { content, expiresAt: now() + ttlMs });
    return content;
  }

  return {
    async get(site) {
      const cached = cache.get(site.id);
      if (cached && now() < cached.expiresAt) return cached.content;

      let pending = inFlight.get(site.id);
      if (!pending) {
        pending = refresh(site).finally(() => inFlight.delete(site.id));
        inFlight.set(site.id, pending);
      }

      try {
        return await pending;
      } catch (error) {
        if (cached) {
          // Back off so a broken source is not hit on every request.
          cache.set(site.id, { content: cached.content, expiresAt: now() + retryAfterErrorMs });
          onStale?.(site.id, error);
          return cached.content;
        }
        throw new ContentUnavailableError(`No valid content available for site "${site.id}"`, {
          cause: error,
        });
      }
    },
    clear() {
      cache.clear();
      inFlight.clear();
    },
  };
}
