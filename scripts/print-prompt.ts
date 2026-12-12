/**
 * Prints the system prompt the API would send for a site. No API key needed.
 *
 *   npm run prompt                 # demo site
 *   npm run prompt -- <site-id>
 */
import { createContentLoader } from '../src/server/content-loader.js';
import { buildSystemPrompt } from '../src/server/prompt.js';
import { getSite } from '../src/server/sites.js';

const siteId = process.argv[2] ?? 'demo';
const site = getSite(siteId);
if (!site) {
  console.error(`Unknown site "${siteId}". Check src/server/sites.config.ts.`);
  process.exit(1);
}

const content = await createContentLoader({ ttlMs: 0 }).get(site);
const prompt = buildSystemPrompt(site, content);

console.log(prompt);
// Rough estimate (≈4 characters per token for English text); the API reports exact usage.
console.error(`\n— ${prompt.length} characters, roughly ${Math.round(prompt.length / 4)} tokens`);
