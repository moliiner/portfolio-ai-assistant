import {
  chatRequestSchema,
  type ChatErrorBody,
  type ChatErrorCode,
  type PublicSiteConfig,
} from '../shared/chat-protocol.js';
import type { ReplyResult, ReplyStreamer } from './claude.js';
import { getClientIp, hashIp } from './client-ip.js';
import { ContentUnavailableError, type ContentLoader } from './content-loader.js';
import { resolveCors } from './cors.js';
import type { UsageLogger } from './logger.js';
import { estimateCostUsd, type PricedModel } from './pricing.js';
import { buildSystemPrompt } from './prompt.js';
import type { RateLimiter } from './rate-limit/index.js';
import type { SiteConfig } from './site-schema.js';
import { encodeSseEvent, SSE_HEADERS } from './sse.js';

/** Requests are tiny (≤ 10 short messages); anything bigger is rejected unread. */
export const MAX_BODY_BYTES = 16_384;

export interface HandlerDeps {
  getSite: (siteId: string) => SiteConfig | undefined;
  /** Union of every site's allowed origins: used for preflight and for errors before the site is known. */
  allOrigins: readonly string[];
  contentLoader: ContentLoader;
  rateLimiter: RateLimiter;
  streamReply: ReplyStreamer;
  model: PricedModel;
  logger: UsageLogger;
  ipSalt: string;
  now?: () => number;
  /** Server-side error reporting. Receives the real error; the client only ever sees a code. */
  reportError?: (context: string, error: unknown) => void;
}

const STATUS_BY_CODE: Record<ChatErrorCode, number> = {
  invalid_request: 400,
  forbidden_origin: 403,
  unknown_site: 404,
  rate_limited: 429,
  unavailable: 503,
  internal: 500,
};

function errorResponse(
  code: ChatErrorCode,
  corsHeaders: Record<string, string>,
  extra: { retryAfter?: number } = {},
): Response {
  const body: ChatErrorBody = { error: code, ...extra };
  const headers: Record<string, string> = { ...corsHeaders, 'Cache-Control': 'no-store' };
  if (extra.retryAfter !== undefined) headers['Retry-After'] = String(extra.retryAfter);
  return Response.json(body, { status: STATUS_BY_CODE[code], headers });
}

function requestHost(request: Request): string | null {
  try {
    return new URL(request.url).host;
  } catch {
    return null;
  }
}

/** Reads the body as text, refusing to buffer more than `limit` bytes. */
async function readBody(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > limit) return null;
  const text = await request.text();
  return new TextEncoder().encode(text).byteLength > limit ? null : text;
}

/**
 * POST /api/chat — validates, rate-limits and streams the answer as SSE.
 *
 * Order of checks: parse → site → CORS → validation → rate limit → content → model.
 * Every failure returns a generic error code; details go to `reportError` only.
 */
export function createChatHandler(deps: HandlerDeps): (request: Request) => Promise<Response> {
  const now = deps.now ?? Date.now;
  const report = deps.reportError ?? (() => undefined);

  return async function handleChat(request) {
    const origin = request.headers.get('origin');
    const host = requestHost(request);
    const genericCors = resolveCors({ origin, host, allowedOrigins: deps.allOrigins });

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: genericCors.allowed ? 204 : 403,
        headers: genericCors.headers,
      });
    }
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS' } });
    }

    try {
      const raw = await readBody(request, MAX_BODY_BYTES);
      let json: unknown;
      try {
        json = raw === null ? undefined : JSON.parse(raw);
      } catch {
        json = undefined;
      }
      if (json === undefined) return errorResponse('invalid_request', genericCors.headers);

      const siteId = (json as { siteId?: unknown } | null)?.siteId;
      const site = typeof siteId === 'string' ? deps.getSite(siteId) : undefined;
      if (!site) return errorResponse('unknown_site', genericCors.headers);

      const cors = resolveCors({ origin, host, allowedOrigins: site.allowedOrigins });
      if (!cors.allowed) return errorResponse('forbidden_origin', cors.headers);

      const parsed = chatRequestSchema.safeParse(json);
      if (!parsed.success) return errorResponse('invalid_request', cors.headers);
      const { lang, messages } = parsed.data;

      const visitor = hashIp(getClientIp(request.headers), deps.ipSalt);
      const quota = await deps.rateLimiter.limit(visitor);
      if (!quota.success) {
        const retryAfter = Math.max(1, Math.ceil((quota.resetAt - now()) / 1000));
        return errorResponse('rate_limited', cors.headers, { retryAfter });
      }

      let systemPrompt: string;
      try {
        systemPrompt = buildSystemPrompt(site, await deps.contentLoader.get(site));
      } catch (error) {
        report('content', error);
        const code = error instanceof ContentUnavailableError ? 'unavailable' : 'internal';
        return errorResponse(code, cors.headers);
      }

      const startedAt = now();
      const abort = new AbortController();
      const signal = AbortSignal.any([request.signal, abort.signal]);
      const reply = deps.streamReply(
        { systemPrompt, messages, lang, ownerName: site.ownerName },
        signal,
      );

      // Wait for the first chunk before committing to a 200 SSE response, so
      // upstream failures (overloaded, bad key…) become a proper HTTP error.
      let next: IteratorResult<string, ReplyResult>;
      try {
        next = await reply.next();
      } catch (error) {
        report('model', error);
        return errorResponse('unavailable', cors.headers);
      }

      let ttftMs: number | null = null;
      let sentText = false;

      const body = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            while (!next.done) {
              if (next.value) {
                ttftMs ??= now() - startedAt;
                sentText = true;
                controller.enqueue(encodeSseEvent({ type: 'delta', text: next.value }));
              }
              next = await reply.next();
            }
            const result = next.value;
            // A refusal or an empty completion would leave an empty bubble in the UI.
            controller.enqueue(
              encodeSseEvent(
                sentText
                  ? { type: 'done', truncated: result.stopReason === 'max_tokens' }
                  : { type: 'error', code: 'unavailable' },
              ),
            );
            deps.logger.log({
              siteId: site.id,
              lang,
              turns: messages.length,
              inputTokens: result.usage.input_tokens,
              cacheReadTokens: result.usage.cache_read_input_tokens ?? 0,
              cacheWriteTokens: result.usage.cache_creation_input_tokens ?? 0,
              outputTokens: result.usage.output_tokens,
              costUsd: estimateCostUsd(deps.model, result.usage),
              ttftMs,
              latencyMs: now() - startedAt,
              stopReason: result.stopReason,
            });
          } catch (error) {
            if (!signal.aborted) {
              report('stream', error);
              controller.enqueue(encodeSseEvent({ type: 'error', code: 'unavailable' }));
            }
          } finally {
            try {
              controller.close();
            } catch {
              // Already closed because the client went away.
            }
          }
        },
        cancel() {
          // The visitor closed the tab or the widget: stop generating (and paying for) tokens.
          abort.abort();
        },
      });

      return new Response(body, { status: 200, headers: { ...cors.headers, ...SSE_HEADERS } });
    } catch (error) {
      report('handler', error);
      return errorResponse('internal', genericCors.headers);
    }
  };
}

/** GET /api/site?siteId=… — public widget settings (name, color, suggested questions). */
export function createSiteHandler(
  deps: Pick<HandlerDeps, 'getSite' | 'allOrigins'>,
): (request: Request) => Response {
  return function handleSite(request) {
    const origin = request.headers.get('origin');
    const host = requestHost(request);
    const genericCors = resolveCors({
      origin,
      host,
      allowedOrigins: deps.allOrigins,
      methods: ['GET', 'OPTIONS'],
    });

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: genericCors.allowed ? 204 : 403,
        headers: genericCors.headers,
      });
    }
    if (request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, OPTIONS' } });
    }

    const siteId = new URL(request.url).searchParams.get('siteId') ?? '';
    const site = deps.getSite(siteId);
    if (!site) return errorResponse('unknown_site', genericCors.headers);

    const cors = resolveCors({
      origin,
      host,
      allowedOrigins: site.allowedOrigins,
      methods: ['GET', 'OPTIONS'],
    });
    // Browsers omit `Origin` on same-origin GETs (e.g. the demo page served by this deployment),
    // so a missing Origin is not a cross-site read. These settings are public anyway: CORS here
    // only decides which other websites may read them from a browser.
    if (!cors.allowed && origin !== null) {
      return errorResponse('forbidden_origin', cors.headers);
    }

    const body: PublicSiteConfig = {
      siteId: site.id,
      ownerName: site.ownerName,
      primaryColor: site.primaryColor,
      suggestedQuestions: site.suggestedQuestions,
      contact: site.contact,
    };
    return Response.json(body, {
      headers: { ...cors.headers, 'Cache-Control': 'public, max-age=300' },
    });
  };
}
