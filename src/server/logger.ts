import type { Language } from '../shared/languages.js';

/**
 * Anonymous usage record. By construction it holds no message text, no IP
 * (raw or hashed) and nothing else that identifies a visitor — only what is
 * needed to understand cost and performance.
 */
export interface UsageRecord {
  siteId: string;
  lang: Language;
  /** Messages in the (trimmed) conversation sent to the model. */
  turns: number;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Time to first streamed token. */
  ttftMs: number | null;
  latencyMs: number;
  stopReason: string | null;
}

export interface UsageLogger {
  log(record: UsageRecord): void;
}

/** Writes one JSON line per request to stdout (Vercel captures it in the function logs). */
export function createConsoleUsageLogger(enabled: boolean): UsageLogger {
  return {
    log(record) {
      if (!enabled) return;
      console.info(JSON.stringify({ event: 'chat_usage', ...record }));
    },
  };
}
