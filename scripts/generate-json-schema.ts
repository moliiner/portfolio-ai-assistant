/**
 * Generates schema/portfolio-content.schema.json from the zod schema.
 *
 *   npm run schema           # write the file
 *   npm run schema -- --check  # fail if the committed file is out of date (CI)
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { toPortfolioJsonSchema } from '../src/shared/content-schema.js';

const OUTPUT = new URL('../schema/portfolio-content.schema.json', import.meta.url);

const schema = toPortfolioJsonSchema();
const generated = `${JSON.stringify(schema, null, 2)}\n`;

if (process.argv.includes('--check')) {
  // Compare parsed JSON, not bytes: Prettier may re-wrap the committed file.
  const current = await readFile(OUTPUT, 'utf8').catch(() => 'null');
  if (!isDeepStrictEqual(JSON.parse(current), schema)) {
    console.error('schema/portfolio-content.schema.json is out of date. Run `npm run schema`.');
    process.exit(1);
  }
  console.log('JSON Schema is up to date.');
} else {
  await mkdir(new URL('.', OUTPUT), { recursive: true });
  await writeFile(OUTPUT, generated);
  console.log('Wrote schema/portfolio-content.schema.json');
}
