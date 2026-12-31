import { describe, expect, it, vi } from 'vitest';
import example from '../examples/content.example.json' with { type: 'json' };
import type { ChatStreamEvent } from '../src/shared/chat-protocol.js';
import {
  createChatHandler,
  createSiteHandler,
  MAX_BODY_BYTES,
  type HandlerDeps,
} from '../src/server/chat-handler.js';
import type { ReplyResult, ReplyStreamer } from '../src/server/claude.js';
import { createContentLoader } from '../src/server/content-loader.js';
import type { UsageRecord } from '../src/server/logger.js';
import { createMemoryRateLimiter } from '../src/server/rate-limit/index.js';
import type { SiteConfig } from '../src/server/site-schema.js';

const ORIGIN = 'https://portfolio.example.com';
const API = 'https://assistant.example.app';

const site: SiteConfig = {
  id: 'demo',
  ownerName: 'Alex Rivera',
  content: { inline: example },
  allowedOrigins: [ORIGIN],
  suggestedQuestions: { en: ['Q?'], es: ['¿P?'], ko: ['질문?'], ja: ['質問?'] },
  primaryColor: '#2563eb',
  contact: { email: 'alex.rivera@example.com' },
};

const usage: ReplyResult = {
  usage: {
    input_tokens: 20,
    output_tokens: 50,
    cache_read_input_tokens: 2000,
    cache_creation_input_tokens: 0,
  },
  stopReason: 'end_turn',
};

function fakeStreamer(chunks: string[], result = usage): ReplyStreamer {
  return async function* () {
    for (const chunk of chunks) yield chunk;
    return result;
  };
}

function setup(overrides: Partial<HandlerDeps> = {}) {
  const logs: UsageRecord[] = [];
  const reportError = vi.fn();
  const streamReply = vi.fn(fakeStreamer(['Alex ', 'builds ', 'web apps.']));
  const deps: HandlerDeps = {
    getSite: (id) => (id === 'demo' ? site : undefined),
    allOrigins: [ORIGIN],
    contentLoader: createContentLoader({ ttlMs: 60_000 }),
    rateLimiter: createMemoryRateLimiter({ maxRequests: 100, windowMs: 60_000 }),
    streamReply,
    model: 'claude-haiku-5-5',
    logger: { log: (record) => logs.push(record) },
    ipSalt: 'test-salt',
    reportError,
    ...overrides,
  };
  return { handle: createChatHandler(deps), logs, reportError, streamReply };
}

function chatRequest(body: unknown, init: { origin?: string | null; ip?: string } = {}): Request {
  const headers = new Headers({ 'content-type': 'application/json' });
  const origin = init.origin === undefined ? ORIGIN : init.origin;
  if (origin) headers.set('origin', origin);
  headers.set('x-forwarded-for', init.ip ?? '203.0.113.7');
  return new Request(`${API}/api/chat`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const validBody = {
  siteId: 'demo',
  lang: 'en',
  messages: [{ role: 'user', content: 'What does Alex do?' }],
};

async function readEvents(response: Response): Promise<ChatStreamEvent[]> {
  const text = await response.text();
  return text
    .split('\n\n')
    .filter(Boolean)
    .map((frame) => JSON.parse(frame.replace(/^data: /, '')) as ChatStreamEvent);
}

describe('POST /api/chat', () => {
  it('streams deltas as SSE and ends with "done"', async () => {
    const { handle } = setup();
    const response = await handle(chatRequest(validBody));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(await readEvents(response)).toEqual([
      { type: 'delta', text: 'Alex ' },
      { type: 'delta', text: 'builds ' },
      { type: 'delta', text: 'web apps.' },
      { type: 'done', truncated: false },
    ]);
  });

  it('flags answers cut off by max_tokens so the widget can say so', async () => {
    const { handle } = setup({
      streamReply: fakeStreamer(['A long answer that'], { ...usage, stopReason: 'max_tokens' }),
    });
    const events = await readEvents(await handle(chatRequest(validBody)));
    expect(events.at(-1)).toEqual({ type: 'done', truncated: true });
  });

  it('passes the system prompt, trimmed history and language to the model', async () => {
    const { handle, streamReply } = setup();
    await (await handle(chatRequest({ ...validBody, lang: 'ko' }))).text();

    const [input] = streamReply.mock.calls[0] ?? [];
    expect(input?.lang).toBe('ko');
    expect(input?.messages).toEqual(validBody.messages);
    expect(input?.systemPrompt).toContain('<portfolio_content>');
    expect(input?.systemPrompt).toContain('Nimbus Labs');
  });

  it('logs anonymous usage with an estimated cost and no message text or IP', async () => {
    const { handle, logs } = setup();
    await (await handle(chatRequest(validBody))).text();

    expect(logs).toHaveLength(1);
    const [record] = logs;
    expect(record).toMatchObject({
      siteId: 'demo',
      lang: 'en',
      turns: 1,
      inputTokens: 20,
      cacheReadTokens: 2000,
      outputTokens: 50,
      stopReason: 'end_turn',
    });
    expect(record?.costUsd).toBeCloseTo((20 * 0.1 + 2000 * 0.01 + 50 * 0.5) / 1e6, 12);
    const serialized = JSON.stringify(record);
    expect(serialized).not.toContain('What does Alex do');
    expect(serialized).not.toContain('203.0.113.7');
  });

  it('rejects origins that are not allowed for the site', async () => {
    const { handle, streamReply } = setup();
    const response = await handle(chatRequest(validBody, { origin: 'https://evil.example.com' }));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'forbidden_origin' });
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(streamReply).not.toHaveBeenCalled();
  });

  it('rejects requests without an Origin header', async () => {
    const { handle } = setup();
    expect((await handle(chatRequest(validBody, { origin: null }))).status).toBe(403);
  });

  it('allows same-origin requests (demo page on the API deployment)', async () => {
    const { handle } = setup();
    expect((await handle(chatRequest(validBody, { origin: API }))).status).toBe(200);
  });

  it('returns unknown_site for unregistered sites', async () => {
    const { handle } = setup();
    const response = await handle(chatRequest({ ...validBody, siteId: 'nope' }));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'unknown_site' });
  });

  it.each([
    ['malformed JSON', '{"siteId": '],
    [
      'a too-long message',
      { ...validBody, messages: [{ role: 'user', content: 'x'.repeat(501) }] },
    ],
    ['no messages', { ...validBody, messages: [] }],
  ])('returns invalid_request for %s', async (_case, body) => {
    const { handle, streamReply } = setup();
    const response = await handle(chatRequest(body));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_request' });
    expect(streamReply).not.toHaveBeenCalled();
  });

  it('rejects oversized bodies without parsing them', async () => {
    const { handle } = setup();
    const response = await handle(
      chatRequest({ ...validBody, padding: 'x'.repeat(MAX_BODY_BYTES) }),
    );
    expect(response.status).toBe(400);
  });

  it('rate limits per visitor with Retry-After', async () => {
    let clock = 0;
    const { handle } = setup({
      rateLimiter: createMemoryRateLimiter({ maxRequests: 1, windowMs: 60_000, now: () => clock }),
      now: () => clock,
    });

    expect((await handle(chatRequest(validBody))).status).toBe(200);
    clock = 15_000;
    const limited = await handle(chatRequest(validBody));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('45');
    expect(await limited.json()).toEqual({ error: 'rate_limited', retryAfter: 45 });
    // CORS headers are present so the widget can read the error.
    expect(limited.headers.get('access-control-allow-origin')).toBe(ORIGIN);

    // A different visitor is not affected.
    expect((await handle(chatRequest(validBody, { ip: '198.51.100.9' }))).status).toBe(200);
  });

  it('returns a generic 503 when the model fails before the first token', async () => {
    const failing: ReplyStreamer = async function* () {
      yield* [];
      throw new Error('upstream 529 overloaded: secret details');
    };
    const { handle, reportError } = setup({ streamReply: failing });
    const response = await handle(chatRequest(validBody));

    expect(response.status).toBe(503);
    const body = await response.text();
    expect(body).toBe('{"error":"unavailable"}');
    expect(reportError).toHaveBeenCalledWith('model', expect.any(Error));
  });

  it('emits an error event when the stream breaks midway', async () => {
    const breaking: ReplyStreamer = async function* () {
      yield 'Partial ';
      throw new Error('connection reset');
    };
    const { handle } = setup({ streamReply: breaking });
    const events = await readEvents(await handle(chatRequest(validBody)));
    expect(events).toEqual([
      { type: 'delta', text: 'Partial ' },
      { type: 'error', code: 'unavailable' },
    ]);
  });

  it('reports an empty completion as an error instead of an empty answer', async () => {
    const { handle } = setup({
      streamReply: fakeStreamer([], { ...usage, stopReason: 'refusal' }),
    });
    const events = await readEvents(await handle(chatRequest(validBody)));
    expect(events).toEqual([{ type: 'error', code: 'unavailable' }]);
  });

  it('returns 503 when the content cannot be loaded', async () => {
    const brokenSite: SiteConfig = { ...site, content: { inline: { schemaVersion: 1 } } };
    const { handle } = setup({ getSite: () => brokenSite });
    const response = await handle(chatRequest(validBody));
    expect(response.status).toBe(503);
  });

  it('answers CORS preflight for known origins only', async () => {
    const { handle } = setup();
    const preflight = (origin: string) =>
      handle(new Request(`${API}/api/chat`, { method: 'OPTIONS', headers: { origin } }));

    const ok = await preflight(ORIGIN);
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
    expect((await preflight('https://evil.example.com')).status).toBe(403);
  });

  it('rejects other methods', async () => {
    const { handle } = setup();
    const response = await handle(new Request(`${API}/api/chat`, { method: 'GET' }));
    expect(response.status).toBe(405);
  });
});

describe('GET /api/site', () => {
  const handle = createSiteHandler({
    getSite: (id) => (id === 'demo' ? site : undefined),
    allOrigins: [ORIGIN],
  });
  const get = (siteId: string, origin = ORIGIN) =>
    handle(new Request(`${API}/api/site?siteId=${siteId}`, { headers: { origin } }));

  it('returns only the public settings of the site', async () => {
    const response = get('demo');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      siteId: 'demo',
      ownerName: 'Alex Rivera',
      primaryColor: '#2563eb',
      suggestedQuestions: site.suggestedQuestions,
      contact: site.contact,
    });
  });

  it('does not leak the content source or allowed origins', async () => {
    const text = await get('demo').text();
    expect(text).not.toContain('allowedOrigins');
    expect(text).not.toContain('Nimbus Labs');
  });

  it('applies the site CORS policy', () => {
    expect(get('demo', 'https://evil.example.com').status).toBe(403);
    expect(get('nope').status).toBe(404);
  });

  it('serves same-origin requests, which browsers send without an Origin header', () => {
    const response = handle(new Request(`${API}/api/site?siteId=demo`));
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});
