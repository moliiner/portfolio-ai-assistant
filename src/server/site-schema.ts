import { z } from 'zod';
import { SUPPORTED_LANGUAGES, type Language } from '../shared/languages.js';

/**
 * Schema for one entry of `sites.config.ts`.
 * Every site is validated at startup, so a typo in the config fails loudly
 * (and in tests) instead of producing a half-working widget.
 */

const isLocalhost = (url: URL) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

/** Content must come over HTTPS (plain HTTP is accepted only for localhost). */
const contentUrl = z.url().refine(
  (value) => {
    const url = new URL(value);
    return url.protocol === 'https:' || (url.protocol === 'http:' && isLocalhost(url));
  },
  { message: 'Content URL must use https (http is allowed only for localhost)' },
);

/** An origin is scheme + host + optional port, with no path: "https://example.com". */
const origin = z.string().refine(
  (value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && url.origin === value;
    } catch {
      return false;
    }
  },
  { message: 'Origin must look like "https://example.com" (no path or trailing slash)' },
);

const questions = z.array(z.string().trim().min(1).max(120)).min(1).max(3);

const suggestedQuestions = z.object(
  Object.fromEntries(SUPPORTED_LANGUAGES.map((lang) => [lang, questions])) as Record<
    Language,
    typeof questions
  >,
);

export const siteConfigSchema = z.object({
  /** Display name, used in the greeting ("Hi! Ask me anything about {ownerName}"). */
  ownerName: z.string().trim().min(1).max(80),
  /**
   * Where the portfolio content lives. Use `url` for real sites (a public JSON
   * file, re-fetched every cache TTL). `inline` embeds the JSON in the bundle
   * and is meant for the demo and tests.
   */
  content: z.union([
    z.object({ url: contentUrl }).strict(),
    z.object({ inline: z.unknown() }).strict(),
  ]),
  /** Origins allowed to call the API for this site (CORS). Same-origin is always allowed. */
  allowedOrigins: z.array(origin).min(1),
  /** 1–3 starter questions per UI language. */
  suggestedQuestions,
  /** Main accent color of the widget, as a 6-digit hex value. */
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex color like #2563eb'),
  /** Where the assistant sends visitors when it does not know an answer. */
  contact: z
    .object({
      email: z.email().optional(),
      url: z.url({ protocol: /^https?$/ }).optional(),
    })
    .refine((c) => c.email || c.url, { message: 'Provide a contact email or URL' }),
});

export type SiteConfigInput = z.input<typeof siteConfigSchema>;
export type SiteConfig = z.output<typeof siteConfigSchema> & { id: string };

/** Site ids appear in the embed snippet, so keep them URL- and HTML-attribute-safe. */
export const siteIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'Site id: lowercase letters, digits and dashes');
