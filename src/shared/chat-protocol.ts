import { z } from 'zod';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './languages.js';
import {
  MAX_ASSISTANT_MESSAGE_CHARS,
  MAX_HISTORY_MESSAGES,
  MAX_INCOMING_MESSAGES,
  MAX_USER_MESSAGE_CHARS,
  type ChatMessage,
} from './protocol.js';

/**
 * Server-side validation of the chat request (zod).
 * Constants and wire types live in `protocol.ts`, which the widget imports
 * without pulling zod into the browser bundle.
 */
export * from './protocol.js';

const userMessage = z.object({
  role: z.literal('user'),
  content: z.string().trim().min(1).max(MAX_USER_MESSAGE_CHARS),
});

const assistantMessage = z.object({
  role: z.literal('assistant'),
  content: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_CHARS),
});

export const chatMessageSchema = z.discriminatedUnion('role', [userMessage, assistantMessage]);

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
