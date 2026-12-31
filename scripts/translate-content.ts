/**
 * Generates translated copies of the portfolio content for the portfolio
 * website itself (the assistant does not need them: it answers in the
 * visitor's language from the English source).
 *
 *   npm run translate                                   # examples/content.example.json
 *   npm run translate -- path/to/content.json           # → content.es.json, content.ko.json
 *   npm run translate -- path/to/content.json --langs es --model claude-haiku-5-5
 *
 * Only prose fields are sent (see scripts/lib/translation.ts); names,
 * technologies, dates and links are copied untouched. The result is validated
 * against the content schema before it is written.
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { validatePortfolioContent } from '../src/shared/content-schema.js';
import { MODEL } from '../src/server/claude.js';
import {
  applyTranslations,
  collectTranslationUnits,
  type TranslationUnits,
} from './lib/translation.js';

const LANGUAGE_NAMES = { es: 'Spanish (Spain)', ko: 'Korean', ja: 'Japanese' } as const;
type TargetLanguage = keyof typeof LANGUAGE_NAMES;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    langs: { type: 'string', default: 'es,ko' },
    model: { type: 'string', default: MODEL },
  },
});

const inputPath = positionals[0] ?? 'examples/content.example.json';
const targets = values.langs
  .split(',')
  .map((lang) => lang.trim())
  .filter((lang): lang is TargetLanguage => lang in LANGUAGE_NAMES);

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const source = validatePortfolioContent(JSON.parse(await readFile(inputPath, 'utf8')));
if (!source.success) {
  console.error(`${inputPath} is not valid portfolio content:\n  ${source.issues.join('\n  ')}`);
  process.exit(1);
}

const units = collectTranslationUnits(source.data);
const ids = Object.keys(units);
console.log(`${inputPath}: ${ids.length} text fields to translate → ${targets.join(', ')}`);

// Structured output: the model must return exactly one translation per id.
const TranslationResult = z.object({
  translations: z.array(z.object({ id: z.string(), text: z.string() })),
});

const client = new Anthropic();

async function translate(lang: TargetLanguage): Promise<TranslationUnits> {
  const response = await client.messages.parse({
    model: values.model,
    max_tokens: 16_000,
    system:
      `You translate a developer's portfolio from English into ${LANGUAGE_NAMES[lang]}. ` +
      'Write natural, professional text for recruiters, keeping the meaning and tone exactly. ' +
      'Keep proper nouns, product and company names, technologies, numbers, dates and URLs unchanged. ' +
      'Do not add, remove or embellish information. Return one item per input id, with the same id.',
    messages: [{ role: 'user', content: JSON.stringify(units, null, 2) }],
    output_config: { format: zodOutputFormat(TranslationResult) },
  });

  const parsed = response.parsed_output;
  if (!parsed) throw new Error(`No parseable output (stop_reason: ${response.stop_reason})`);
  const result: TranslationUnits = {};
  for (const { id, text } of parsed.translations) if (id in units) result[id] = text;
  return result;
}

function outputPath(lang: TargetLanguage): string {
  // content.json → content.es.json ; content.example.json → content.example.es.json
  const ext = extname(inputPath);
  return join(dirname(inputPath), `${basename(inputPath, ext)}.${lang}${ext}`);
}

let failed = false;
for (const lang of targets) {
  try {
    const translated = applyTranslations(source.data, await translate(lang));
    const check = validatePortfolioContent(translated);
    if (!check.success)
      throw new Error(`Translation breaks the schema: ${check.issues.join('; ')}`);
    await writeFile(outputPath(lang), `${JSON.stringify(translated, null, 2)}\n`);
    console.log(`  ✓ ${lang} → ${outputPath(lang)}`);
  } catch (error) {
    failed = true;
    console.error(`  ✗ ${lang}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
process.exit(failed ? 1 : 0);
