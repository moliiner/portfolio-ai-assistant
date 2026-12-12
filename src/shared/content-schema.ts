import { z } from 'zod';

/**
 * Portfolio content schema — the single source of truth.
 *
 * - Runtime validation (backend, scripts) uses these zod schemas.
 * - `schema/portfolio-content.schema.json` is generated from them
 *   (`npm run schema`) so editors can autocomplete/validate the JSON file.
 *
 * String limits are generous for real portfolios but bound the size of the
 * system prompt, which keeps per-message cost predictable.
 */

const text = (max: number) => z.string().trim().min(1).max(max);

/** "2024" or "2024-03". Keeps dates explicit so the model never has to guess them. */
const partialDate = z
  .string()
  .regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, 'Use "YYYY" or "YYYY-MM"')
  .describe('Date as "YYYY" or "YYYY-MM"');

const httpUrl = z
  .url({ protocol: /^https?$/ })
  .max(500)
  .describe('Absolute http(s) URL');

const tags = (maxItems: number) => z.array(text(60)).max(maxItems).default([]);

export const linkSchema = z.object({
  label: text(80),
  url: httpUrl,
});

export const profileSchema = z.object({
  name: text(120),
  headline: text(200).describe('One-line professional title, e.g. "Full-stack developer"'),
  summary: text(2000).describe('Short bio in the first person or third person'),
  location: text(120).optional(),
  availability: text(300)
    .optional()
    .describe('e.g. "Open to remote full-time roles from June 2026"'),
});

export const experienceSchema = z.object({
  role: text(120),
  company: text(120),
  location: text(120).optional(),
  start: partialDate,
  end: partialDate.nullable().optional().describe('Omit or null for a current position'),
  summary: text(1000).optional(),
  highlights: z.array(text(400)).max(10).default([]),
  stack: tags(30),
});

export const educationSchema = z.object({
  degree: text(200),
  institution: text(200),
  start: partialDate.optional(),
  end: partialDate.nullable().optional(),
  summary: text(1000).optional(),
});

export const certificationSchema = z.object({
  name: text(200),
  issuer: text(120),
  date: partialDate.optional(),
  url: httpUrl.optional(),
});

export const projectSchema = z.object({
  name: text(120),
  description: text(1500),
  stack: tags(30),
  year: partialDate.optional(),
  role: text(200).optional().describe('What the owner did in this project'),
  highlights: z.array(text(400)).max(10).default([]),
  links: z.array(linkSchema).max(10).default([]),
});

export const skillGroupSchema = z.object({
  category: text(80).describe('e.g. "Languages", "Frontend", "Cloud"'),
  items: z.array(text(60)).min(1).max(50),
});

export const spokenLanguageSchema = z.object({
  language: text(60),
  level: text(60).describe('e.g. "Native", "C1", "Professional working proficiency"'),
});

export const contactSchema = z
  .object({
    email: z.email().max(200).optional(),
    website: httpUrl.optional(),
    linkedin: httpUrl.optional(),
    github: httpUrl.optional(),
    other: z.array(linkSchema).max(10).default([]),
  })
  .refine((c) => c.email || c.website || c.linkedin || c.github || c.other.length > 0, {
    message: 'Provide at least one contact channel',
  });

export const faqSchema = z.object({
  question: text(300),
  answer: text(1500),
});

export const portfolioContentSchema = z
  .object({
    $schema: z.string().optional().describe('Path or URL of this JSON Schema, for editors'),
    schemaVersion: z.literal(1),
    profile: profileSchema,
    experience: z.array(experienceSchema).max(30).default([]),
    education: z.array(educationSchema).max(15).default([]),
    certifications: z.array(certificationSchema).max(40).default([]),
    projects: z.array(projectSchema).max(40).default([]),
    skills: z.array(skillGroupSchema).max(20).default([]),
    languages: z.array(spokenLanguageSchema).max(15).default([]),
    contact: contactSchema,
    faqs: z.array(faqSchema).max(30).default([]),
  })
  .meta({
    title: 'Portfolio content',
    description:
      'Everything the portfolio assistant is allowed to know about the portfolio owner. ' +
      'Anything not in this file is, for the assistant, unknown.',
  });

/** Content as written in the JSON file (optional arrays may be missing). */
export type PortfolioContentInput = z.input<typeof portfolioContentSchema>;
/** Content after validation (defaults applied, strings trimmed). */
export type PortfolioContent = z.output<typeof portfolioContentSchema>;

export type ContentValidationResult =
  { success: true; data: PortfolioContent } | { success: false; issues: string[] };

/**
 * JSON Schema (draft 2020-12) of the *input* shape, i.e. what authors write.
 * Written to `schema/portfolio-content.schema.json` by `npm run schema`.
 */
export function toPortfolioJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(portfolioContentSchema, { io: 'input', target: 'draft-2020-12' });
}

/** Validates unknown JSON and returns readable issue paths instead of throwing. */
export function validatePortfolioContent(input: unknown): ContentValidationResult {
  const result = portfolioContentSchema.safeParse(input);
  if (result.success) return { success: true, data: result.data };
  return {
    success: false,
    issues: result.error.issues.map(
      (issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`,
    ),
  };
}
