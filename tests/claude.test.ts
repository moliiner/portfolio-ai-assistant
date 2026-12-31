import { describe, expect, it } from 'vitest';
import { buildMessageParams, MODEL } from '../src/server/claude.js';
import { estimateCostUsd } from '../src/server/pricing.js';

const input = {
  systemPrompt: 'SYSTEM PROMPT',
  ownerName: 'Alex Rivera',
  lang: 'es' as const,
  messages: [
    { role: 'user' as const, content: 'Hola' },
    { role: 'assistant' as const, content: '¡Hola! ¿En qué puedo ayudarte?' },
    { role: 'user' as const, content: '¿Qué proyectos tiene?' },
  ],
};

describe('buildMessageParams', () => {
  const params = buildMessageParams(input, 400);

  it('uses Claude Haiku 5.5 with the configured max_tokens', () => {
    expect(params.model).toBe('claude-haiku-5-5');
    expect(MODEL).toBe('claude-haiku-5-5');
    expect(params.max_tokens).toBe(400);
  });

  it('puts the cache breakpoint on the system prompt (instructions + content)', () => {
    expect(params.system).toEqual([
      { type: 'text', text: 'SYSTEM PROMPT', cache_control: { type: 'ephemeral' } },
    ]);
  });

  it('keeps the history and appends the language hint as a final system message', () => {
    expect(params.messages.slice(0, 3)).toEqual(input.messages);
    expect(params.messages).toHaveLength(4);
    expect(params.messages[3]).toEqual({
      role: 'system',
      content: expect.stringContaining('interface language is Spanish') as unknown,
    });
  });

  it('does not depend on the language in the cached prefix', () => {
    const english = buildMessageParams({ ...input, lang: 'en' }, 400);
    expect(english.system).toEqual(params.system);
    expect(english.messages.slice(0, 3)).toEqual(params.messages.slice(0, 3));
  });

  it('disables extended thinking and asks for low effort (short chat answers)', () => {
    expect(params.thinking).toEqual({ type: 'disabled' });
    expect(params.output_config).toEqual({ effort: 'low' });
  });
});

describe('estimateCostUsd', () => {
  it('prices uncached input, cache reads/writes and output separately', () => {
    const cost = estimateCostUsd('claude-haiku-5-5', {
      input_tokens: 1_000_000,
      cache_creation_input_tokens: 1_000_000,
      cache_read_input_tokens: 1_000_000,
      output_tokens: 1_000_000,
    });
    expect(cost).toBeCloseTo(0.1 + 0.125 + 0.01 + 0.5, 10);
  });

  it('treats missing cache fields as zero', () => {
    expect(
      estimateCostUsd('claude-haiku-5-5', { input_tokens: 1000, output_tokens: 0 }),
    ).toBeCloseTo(0.0001, 10);
  });
});
