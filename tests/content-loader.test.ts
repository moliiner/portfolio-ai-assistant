import { beforeEach, describe, expect, it, vi } from 'vitest';
import example from '../examples/content.example.json' with { type: 'json' };
import { ContentUnavailableError, createContentLoader } from '../src/server/content-loader.js';

const TTL = 10 * 60_000;
const site = { id: 'test', content: { url: 'https://example.com/content.json' } };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('createContentLoader', () => {
  let clock: number;
  const now = () => clock;

  beforeEach(() => {
    clock = 1_000_000;
  });

  it('fetches, validates and caches content within the TTL', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(example));
    const loader = createContentLoader({ ttlMs: TTL, fetchFn, now });

    const first = await loader.get(site);
    clock += TTL - 1;
    const second = await loader.get(site);

    expect(first.profile.name).toBe('Alex Rivera');
    expect(second).toBe(first);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('refetches after the TTL expires', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(example));
    const loader = createContentLoader({ ttlMs: TTL, fetchFn, now });

    await loader.get(site);
    clock += TTL;
    await loader.get(site);

    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('serves the last valid version when a refresh fails, then backs off', async () => {
    const onStale = vi.fn();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(example))
      .mockResolvedValue(jsonResponse({ error: 'boom' }, 500));
    const loader = createContentLoader({
      ttlMs: TTL,
      fetchFn,
      now,
      onStale,
      retryAfterErrorMs: 30_000,
    });

    const original = await loader.get(site);
    clock += TTL;
    const stale = await loader.get(site);
    clock += 29_999;
    await loader.get(site); // still backing off: no new fetch

    expect(stale).toBe(original);
    expect(onStale).toHaveBeenCalledOnce();
    expect(fetchFn).toHaveBeenCalledTimes(2);

    clock += 1;
    await loader.get(site); // back-off over: retries
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('serves the last valid version when new content is invalid', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(example))
      .mockResolvedValue(jsonResponse({ schemaVersion: 1 }));
    const loader = createContentLoader({ ttlMs: TTL, fetchFn, now });

    await loader.get(site);
    clock += TTL;

    await expect(loader.get(site)).resolves.toMatchObject({ profile: { name: 'Alex Rivera' } });
  });

  it('throws ContentUnavailableError when there is no valid version at all', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('network down');
    });
    const loader = createContentLoader({ ttlMs: TTL, fetchFn, now });

    await expect(loader.get(site)).rejects.toBeInstanceOf(ContentUnavailableError);
  });

  it('rejects oversized responses', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(example));
    const loader = createContentLoader({ ttlMs: TTL, fetchFn, now, maxBytes: 100 });

    await expect(loader.get(site)).rejects.toBeInstanceOf(ContentUnavailableError);
  });

  it('shares one in-flight fetch between concurrent requests', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(example));
    const loader = createContentLoader({ ttlMs: TTL, fetchFn, now });

    await Promise.all([loader.get(site), loader.get(site), loader.get(site)]);

    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('validates inline content without any network call', async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const loader = createContentLoader({ ttlMs: TTL, fetchFn, now });

    const content = await loader.get({ id: 'inline', content: { inline: example } });

    expect(content.projects.map((p) => p.name)).toEqual(['TrailMate', 'Ledgerly']);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
