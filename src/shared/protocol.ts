import type { Language } from './languages.js';

/**
 * Wire protocol between the widget and the API: constants and types only.
 *
 * This module has no runtime dependencies on purpose — the widget imports it,
 * and anything imported here ends up in `chatbot.js`. The zod schemas that
 * enforce these limits on the server live in `chat-protocol.ts`.
 */

/** Visitor messages are capped at 500 characters (enforced by the API and the widget's textarea). */
export const MAX_USER_MESSAGE_CHARS = 500;
/**
 * Assistant messages echoed back as history are model output (≤ max_tokens),
 * so they get a looser cap; it still bounds the request size.
 */
export const MAX_ASSISTANT_MESSAGE_CHARS = 4_000;
/** Only the most recent messages are sent to the model. */
export const MAX_HISTORY_MESSAGES = 10;
/** Hard ceiling on what a client may send at all, before trimming to MAX_HISTORY_MESSAGES. */
export const MAX_INCOMING_MESSAGES = 50;

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequestBody {
  siteId: string;
  lang: Language;
  messages: ChatMessage[];
}

/** Error codes the client can map to friendly, localized messages. */
export const CHAT_ERROR_CODES = [
  'invalid_request',
  'unknown_site',
  'forbidden_origin',
  'rate_limited',
  'unavailable',
  'internal',
] as const;
export type ChatErrorCode = (typeof CHAT_ERROR_CODES)[number];

/** Server-sent events emitted by `/api/chat`, one JSON object per `data:` line. */
export type ChatStreamEvent =
  | { type: 'delta'; text: string }
  /** `truncated` is true when the answer hit max_tokens and was cut off. */
  | { type: 'done'; truncated: boolean }
  | { type: 'error'; code: ChatErrorCode };

/** JSON body of non-streaming error responses (4xx/5xx before the stream starts). */
export interface ChatErrorBody {
  error: ChatErrorCode;
  /** Seconds until the visitor may retry (rate limiting only). */
  retryAfter?: number;
}

/** Public, non-secret part of a site's config, served to the widget by `/api/site`. */
export interface PublicSiteConfig {
  siteId: string;
  ownerName: string;
  primaryColor: string;
  suggestedQuestions: Record<Language, string[]>;
  contact: { email?: string; url?: string };
}
