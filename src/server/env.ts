import { z } from 'zod';

/**
 * Server configuration read from environment variables (documented in .env.example).
 * Parsed once with zod so a typo such as CHAT_MAX_TOKENS=abc fails at startup.
 */

const positiveInt = (fallback: number, max: number) =>
  z.coerce.number().int().positive().max(max).default(fallback);

const optionalString = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const envSchema = z.object({
  ANTHROPIC_API_KEY: optionalString,
  CHAT_MAX_TOKENS: positiveInt(400, 4_000),
  CONTENT_CACHE_TTL_SECONDS: positiveInt(600, 86_400),
  RATE_LIMIT_MAX_REQUESTS: positiveInt(20, 10_000),
  RATE_LIMIT_WINDOW_SECONDS: positiveInt(600, 86_400),
  UPSTASH_REDIS_REST_URL: optionalString,
  UPSTASH_REDIS_REST_TOKEN: optionalString,
  // Names used by Vercel's Upstash (Marketplace) integration for the same values.
  KV_REST_API_URL: optionalString,
  KV_REST_API_TOKEN: optionalString,
  ANALYTICS_LOGGING: z
    .string()
    .optional()
    .transform((value) => value?.trim().toLowerCase() === 'true'),
  IP_HASH_SALT: optionalString,
});

export type ServerEnv = z.output<typeof envSchema>;

/** Treats empty strings as "unset" so `.env` placeholders like `CHAT_MAX_TOKENS=` use defaults. */
export function parseEnv(raw: Record<string, string | undefined>): ServerEnv {
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== undefined && value.trim() !== ''),
  );
  return envSchema.parse(cleaned);
}
