import Anthropic from '@anthropic-ai/sdk';
import { createChatHandler, createSiteHandler } from './chat-handler.js';
import { createClaudeReplyStreamer, MODEL } from './claude.js';
import { createContentLoader } from './content-loader.js';
import { parseEnv } from './env.js';
import { createConsoleUsageLogger } from './logger.js';
import { createRateLimiter } from './rate-limit/index.js';
import { getAllAllowedOrigins, getSite } from './sites.js';

/**
 * Composition root: builds the real dependencies from environment variables.
 * Created lazily once per serverless instance and reused across invocations,
 * so the content cache and the in-memory rate limiter survive warm starts.
 */

export interface App {
  chat: (request: Request) => Promise<Response>;
  site: (request: Request) => Response;
}

let app: App | undefined;

export function getApp(): App {
  app ??= createApp(process.env);
  return app;
}

function reportError(context: string, error: unknown): void {
  // Only the error type and message, never request bodies (they may contain personal data).
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`[portfolio-ai-assistant] ${context} error — ${detail}`);
}

export function createApp(rawEnv: Record<string, string | undefined>): App {
  const env = parseEnv(rawEnv);

  if (!env.ANTHROPIC_API_KEY) {
    // Fail loudly in logs; the client still gets only a generic error.
    console.error('[portfolio-ai-assistant] ANTHROPIC_API_KEY is not set.');
  }
  if (!env.IP_HASH_SALT) {
    console.warn(
      '[portfolio-ai-assistant] IP_HASH_SALT is not set; using a per-instance random salt.',
    );
  }

  const { limiter, backend } = createRateLimiter(
    { maxRequests: env.RATE_LIMIT_MAX_REQUESTS, windowMs: env.RATE_LIMIT_WINDOW_SECONDS * 1000 },
    env,
  );
  console.info(`[portfolio-ai-assistant] rate limiter: ${backend}`);

  // One retry: the visitor is waiting, so a long retry chain is worse than a quick error.
  const client = new Anthropic({
    maxRetries: 1,
    ...(env.ANTHROPIC_API_KEY ? { apiKey: env.ANTHROPIC_API_KEY } : {}),
  });
  const deps = {
    getSite,
    allOrigins: getAllAllowedOrigins(),
    contentLoader: createContentLoader({
      ttlMs: env.CONTENT_CACHE_TTL_SECONDS * 1000,
      onStale: (siteId, error) => reportError(`content refresh (${siteId}), serving stale`, error),
    }),
    rateLimiter: limiter,
    streamReply: createClaudeReplyStreamer(client, env.CHAT_MAX_TOKENS),
    model: MODEL,
    logger: createConsoleUsageLogger(env.ANALYTICS_LOGGING),
    ipSalt: env.IP_HASH_SALT ?? crypto.randomUUID(),
    reportError,
  };

  return { chat: createChatHandler(deps), site: createSiteHandler(deps) };
}
