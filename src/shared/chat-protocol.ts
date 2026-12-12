import { z } from 'zod';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, type Language } from './languages.js';

/**
 * Wire protocol between the widget and `/api/chat`.
 * Shared by both sides so a breaking change fails the type checker, not production.
 */

/** Visitor messages are capped at 500 characters (also enforced in the widget's textarea). */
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

const userMessage = z.object({
  role: z.literal('user'),
  content: z.string().trim().min(1).max(MAX_USER_MESSAGE_CHARS),
});

const assistantMessage = z.object({
  role: z.literal('assistant'),
  content: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_CHARS),
});

export const chatMessageSchema = z.discriminatedUnion('role', [userMessage, assistantMessage]);
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatRequestSchema = z.object({
  siteId: z.string().min(1).max(40),
  lang: z.enum(SUPPORTED_LANGUAGES).catch(DEFAULT_LANGUAGE).default(DEFAULT_LANGUAGE),
  messages: z
    .array(chatMessageSchema)
    .min(1)
    .max(MAX_INCOMING_MESSAGES)
    .refine((messages) => messages.at(-1)?.role === 'user', {
      message: 'The last message must come from the user',
    })
    .transform(keepRecentHistory),
});

export type ChatRequest = z.output<typeof chatRequestSchema>;
export type ChatRequestInput = z.input<typeof chatRequestSchema>;

/**
 * Keeps the last MAX_HISTORY_MESSAGES messages and makes sure the window
 * starts with a user turn (the Messages API requires it).
 */
export function keepRecentHistory(messages: ChatMessage[]): ChatMessage[] {
  const recent = messages.slice(-MAX_HISTORY_MESSAGES);
  const firstUser = recent.findIndex((m) => m.role === 'user');
  return recent.slice(firstUser);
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
