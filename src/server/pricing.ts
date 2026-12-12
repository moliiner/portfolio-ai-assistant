/**
 * Token prices used for the anonymous cost estimate in logs and the README.
 * USD per million tokens, Claude API first-party rates for prompts ≤ 100K tokens.
 * Cache writes (5-minute TTL) cost 1.25× input; cache reads cost 0.1× input.
 * Check https://platform.claude.com/docs/en/about-claude/pricing before relying on them.
 */
export const MODEL_PRICING_PER_MTOK = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
} as const;

export type PricedModel = keyof typeof MODEL_PRICING_PER_MTOK;

/** The subset of `Anthropic.Usage` the estimate needs. */
export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

export function estimateCostUsd(model: PricedModel, usage: TokenUsage): number {
  const price = MODEL_PRICING_PER_MTOK[model];
  const cost =
    usage.input_tokens * price.input +
    (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
    (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
    usage.output_tokens * price.output;
  return cost / 1_000_000;
}
