import { describe, expect, it } from 'vitest';
import {
  chatRequestSchema,
  MAX_HISTORY_MESSAGES,
  MAX_USER_MESSAGE_CHARS,
  type ChatMessage,
} from '../src/shared/chat-protocol.js';

const user = (content: string): ChatMessage => ({ role: 'user', content });
const assistant = (content: string): ChatMessage => ({ role: 'assistant', content });

function conversation(turns: number): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (let i = 0; i < turns; i++) messages.push(user(`q${i}`), assistant(`a${i}`));
  messages.push(user('last'));
  return messages;
}

describe('chatRequestSchema', () => {
  it('accepts a simple request', () => {
    const parsed = chatRequestSchema.parse({
      siteId: 'demo',
      lang: 'es',
      messages: [user('Hola')],
    });
    expect(parsed).toEqual({ siteId: 'demo', lang: 'es', messages: [user('Hola')] });
  });

  it(`accepts user messages of exactly ${MAX_USER_MESSAGE_CHARS} characters`, () => {
    const result = chatRequestSchema.safeParse({
      siteId: 'demo',
      messages: [user('x'.repeat(MAX_USER_MESSAGE_CHARS))],
    });
    expect(result.success).toBe(true);
  });

  it(`rejects user messages longer than ${MAX_USER_MESSAGE_CHARS} characters`, () => {
    const result = chatRequestSchema.safeParse({
      siteId: 'demo',
      messages: [user('x'.repeat(MAX_USER_MESSAGE_CHARS + 1))],
    });
    expect(result.success).toBe(false);
  });

  it('allows longer assistant messages in the history', () => {
    const result = chatRequestSchema.safeParse({
      siteId: 'demo',
      messages: [user('hi'), assistant('y'.repeat(1_500)), user('more')],
    });
    expect(result.success).toBe(true);
  });

  it(`keeps only the last ${MAX_HISTORY_MESSAGES} messages, starting with a user turn`, () => {
    const { messages } = chatRequestSchema.parse({ siteId: 'demo', messages: conversation(12) });

    // The last 10 are a7, q8 … a11, last; the leading assistant turn (a7) is dropped.
    expect(messages).toHaveLength(MAX_HISTORY_MESSAGES - 1);
    expect(messages[0]).toEqual(user('q8'));
    expect(messages.at(-1)).toEqual(user('last'));
  });

  it('keeps short conversations untouched', () => {
    const { messages } = chatRequestSchema.parse({ siteId: 'demo', messages: conversation(2) });
    expect(messages).toEqual(conversation(2));
  });

  it('requires the last message to be from the user', () => {
    const result = chatRequestSchema.safeParse({
      siteId: 'demo',
      messages: [user('hi'), assistant('hello')],
    });
    expect(result.success).toBe(false);
  });

  it.each([
    ['empty messages', { siteId: 'demo', messages: [] }],
    ['blank message', { siteId: 'demo', messages: [user('   ')] }],
    ['unknown role', { siteId: 'demo', messages: [{ role: 'system', content: 'hi' }] }],
    ['missing siteId', { messages: [user('hi')] }],
    ['too many messages', { siteId: 'demo', messages: conversation(30) }],
  ])('rejects %s', (_case, body) => {
    expect(chatRequestSchema.safeParse(body).success).toBe(false);
  });

  it.each([undefined, 'fr', 42])('falls back to English for lang=%s', (lang) => {
    const parsed = chatRequestSchema.parse({ siteId: 'demo', lang, messages: [user('hi')] });
    expect(parsed.lang).toBe('en');
  });
});
