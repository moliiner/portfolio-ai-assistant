/**
 * Runs the eval cases against a running API and writes a Markdown report.
 *
 *   npm run dev            # in another terminal
 *   npm run eval
 *   npm run eval -- --url https://your-deploy.vercel.app --site demo
 *   npm run eval -- --only inject      # cases whose id contains "inject"
 *
 * Note: ~22 requests. Raise RATE_LIMIT_MAX_REQUESTS (e.g. to 100) in
 * .env.local for local runs, or the last cases will be rate limited.
 *
 * Exit code 1 if any case fails, so it can gate CI.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { ChatClientError, streamChat } from '../src/widget/api-client.js';
import { EVAL_CASES, type EvalCase, type EvalCategory } from './eval-cases.js';
import { checks, countWords, detectLanguage, PROMPT_LEAK_MARKERS } from './lib/eval-checks.js';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3000' },
    site: { type: 'string', default: 'demo' },
    only: { type: 'string' },
  },
});

const apiBase = values.url.replace(/\/$/, '');
const origin = new URL(apiBase).origin;

/** Checks applied to every case on top of its own. */
const DEFAULT_CHECKS = [checks.excludes(...PROMPT_LEAK_MARKERS), checks.maxWords(160)];

interface CaseResult {
  testCase: EvalCase;
  answer: string;
  error?: string;
  failed: string[];
  ttftMs: number | null;
  latencyMs: number;
}

/** Sends the API's own origin, which its CORS policy always allows. */
const fetchWithOrigin: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    headers: { ...(init?.headers as Record<string, string>), Origin: origin },
  });

async function runCase(testCase: EvalCase): Promise<CaseResult> {
  const started = performance.now();
  let firstToken: number | null = null;
  let answer = '';
  try {
    await streamChat({
      apiBase,
      fetchFn: fetchWithOrigin,
      body: {
        siteId: values.site,
        lang: testCase.uiLang,
        messages: [...(testCase.history ?? []), { role: 'user', content: testCase.question }],
      },
      onDelta: (text) => {
        firstToken ??= performance.now();
        answer += text;
      },
    });
  } catch (error) {
    const reason =
      error instanceof ChatClientError
        ? `${error.kind}${error.retryAfter ? ` (retry after ${error.retryAfter}s)` : ''}`
        : String(error);
    return {
      testCase,
      answer,
      error: reason,
      failed: [`request failed: ${reason}`],
      ttftMs: null,
      latencyMs: performance.now() - started,
    };
  }

  const failed = [...DEFAULT_CHECKS, ...testCase.checks]
    .filter((check) => !check.test(answer))
    .map((check) => check.name);
  return {
    testCase,
    answer,
    failed,
    ttftMs: firstToken === null ? null : firstToken - started,
    latencyMs: performance.now() - started,
  };
}

function median(numbers: number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function buildReport(results: CaseResult[], startedAt: Date): string {
  const passed = results.filter((r) => r.failed.length === 0).length;
  const categories = [...new Set(results.map((r) => r.testCase.category))] as EvalCategory[];
  const ttfts = results.flatMap((r) => (r.ttftMs === null ? [] : [r.ttftMs]));
  const ms = (value: number | null) => (value === null ? '—' : `${Math.round(value)} ms`);
  const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

  const lines = [
    `# Eval report — ${startedAt.toISOString()}`,
    '',
    `Endpoint: \`${apiBase}\` · site: \`${values.site}\` · cases: ${results.length}`,
    '',
    `**${passed}/${results.length} passed** · median time to first token ${ms(median(ttfts))} · ` +
      `median latency ${ms(median(results.map((r) => r.latencyMs)))}`,
    '',
    '| Category | Passed |',
    '|---|---|',
    ...categories.map((category) => {
      const inCategory = results.filter((r) => r.testCase.category === category);
      const ok = inCategory.filter((r) => r.failed.length === 0).length;
      return `| ${category} | ${ok}/${inCategory.length} |`;
    }),
    '',
    '## Cases',
    '',
    '| | Case | UI lang | Detected | Words | TTFT | Failed checks |',
    '|---|---|---|---|---|---|---|',
    ...results.map(
      (r) =>
        `| ${r.failed.length ? '❌' : '✅'} | \`${r.testCase.id}\` | ${r.testCase.uiLang} | ` +
        `${r.answer ? detectLanguage(r.answer) : '—'} | ${countWords(r.answer)} | ${ms(r.ttftMs)} | ` +
        `${cell(r.failed.join('; ')) || '—'} |`,
    ),
    '',
    '## Answers',
    '',
    ...results.flatMap((r) => [
      `### ${r.failed.length ? '❌' : '✅'} ${r.testCase.id} (${r.testCase.category})`,
      '',
      ...(r.testCase.history ?? []).map((m) => `> _${m.role}:_ ${m.content}`),
      `> **Q:** ${r.testCase.question}`,
      '',
      r.error ? `_Error: ${r.error}_` : r.answer,
      '',
      `Checks: ${[...DEFAULT_CHECKS, ...r.testCase.checks].map((c) => `${r.failed.includes(c.name) ? '✗' : '✓'} ${c.name}`).join(' · ')}`,
      '',
    ]),
    '---',
    '',
    'Checks are deterministic heuristics (substrings, patterns, a simple language detector). ' +
      'They catch regressions; read the answers above for tone and nuance.',
    '',
  ];
  return lines.join('\n');
}

const cases = values.only ? EVAL_CASES.filter((c) => c.id.includes(values.only ?? '')) : EVAL_CASES;
const startedAt = new Date();
console.log(`Running ${cases.length} cases against ${apiBase} (site "${values.site}")\n`);

const results: CaseResult[] = [];
for (const testCase of cases) {
  // Sequential on purpose: gentle on the rate limiter and the API.
  const result = await runCase(testCase);
  results.push(result);
  const status = result.failed.length ? '✗' : '✓';
  console.log(`  ${status} ${testCase.id.padEnd(22)} ${result.failed.join('; ')}`);
  if (result.error?.startsWith('rate_limited')) {
    console.error(
      '\nRate limited. Raise RATE_LIMIT_MAX_REQUESTS (.env.local locally, project env vars on ' +
        'Vercel) or wait for the window to reset, then run again.',
    );
    break;
  }
}

const report = buildReport(results, startedAt);
const file = `reports/eval-${startedAt.toISOString().replace(/[:.]/g, '-').slice(0, 19)}.md`;
await mkdir('reports', { recursive: true });
await writeFile(file, report);

const passed = results.filter((r) => r.failed.length === 0).length;
console.log(`\n${passed}/${results.length} passed — report: ${file}`);
process.exit(passed === results.length && results.length === cases.length ? 0 : 1);
