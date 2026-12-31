import type Anthropic from '@anthropic-ai/sdk';
import type { ChatMessage } from '../shared/chat-protocol.js';
import type { Language } from '../shared/languages.js';
import type { PricedModel, TokenUsage } from './pricing.js';
import { buildLanguageHint } from './prompt.js';

export const MODEL: PricedModel = 'claude-haiku-5-5';

export interface ReplyInput {
  systemPrompt: string;
  messages: ChatMessage[];
  lang: Language;
  ownerName: string;
}

export interface ReplyResult {
  usage: TokenUsage;
  stopReason: string | null;
}

/**
 * Streams the reply as text chunks and returns usage once the stream ends.
 * The handler depends on this type, not on the SDK, so tests can fake it.
 */
export type ReplyStreamer = (
  input: ReplyInput,
  signal: AbortSignal,
) => AsyncGenerator<string, ReplyResult>;

/**
 * Builds the Messages API request. Pure, so the caching layout is unit-tested:
 *
 *   system   [instructions + portfolio content]  ← cache_control breakpoint
 *   messages [...history, user turn, operator note with the UI language]
 *
 * Everything before the breakpoint is identical for every visitor of a site,
 * so after the first request it is read from cache at 10% of the input price.
 */
export function buildMessageParams(
  input: ReplyInput,
  maxTokens: number,
): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model: MODEL,
    max_tokens: maxTokens,
    system: [{ type: 'text', text: input.systemPrompt, cache_control: { type: 'ephemeral' } }],
    messages: [
      ...input.messages.map((m) => ({ role: m.role, content: m.content })),
      // Mid-conversation system message: the operator channel, which visitors
      // cannot spoof, placed after the cached prefix so it never invalidates it.
      {
        role: 'system',
        content: buildLanguageHint(
          input.lang,
          input.ownerName,
          input.messages.at(-1)?.content ?? '',
        ),
      },
    ],
    // Short conversational answers grounded in a small context do not need
    // extended reasoning; turning it off keeps time-to-first-token low and
    // avoids paying for thinking tokens. `effort: low` also favours concise replies.
    thinking: { type: 'disabled' },
    output_config: { effort: 'low' },
  };
}

export function createClaudeReplyStreamer(client: Anthropic, maxTokens: number): ReplyStreamer {
  return async function* streamReply(input, signal) {
    const stream = client.messages.stream(buildMessageParams(input, maxTokens), { signal });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield event.delta.text;
      }
    }

    const message = await stream.finalMessage();
    return { usage: message.usage, stopReason: message.stop_reason };
  };
}
