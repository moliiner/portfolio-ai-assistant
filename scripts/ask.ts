/**
 * Asks the running API one question and prints the streamed answer.
 * Handy smoke test that avoids shell-quoting JSON (PowerShell mangles it).
 *
 *   npm run ask -- "¿Qué proyectos tiene Alex?"
 *   npm run ask -- "What does Alex do?" --lang en --site demo --url http://localhost:3000
 */
import { parseArgs } from 'node:util';
import type { ChatRequestInput, ChatStreamEvent } from '../src/shared/chat-protocol.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    site: { type: 'string', default: 'demo' },
    lang: { type: 'string', default: 'es' },
    url: { type: 'string', default: 'http://localhost:3000' },
  },
});

const question = positionals.join(' ').trim() || '¿Qué proyectos tiene Alex?';
const body: ChatRequestInput = {
  siteId: values.site,
  lang: values.lang as ChatRequestInput['lang'],
  messages: [{ role: 'user', content: question }],
};

console.log(`> ${question}\n`);
const started = Date.now();

const response = await fetch(`${values.url}/api/chat`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: values.url },
  body: JSON.stringify(body),
});

if (!response.ok || !response.body) {
  console.error(`HTTP ${response.status}: ${await response.text()}`);
  console.error('Check the dev server terminal for the "model error — …" line.');
  process.exit(1);
}

let firstTokenAt: number | undefined;
let buffer = '';
const decoder = new TextDecoder();

for await (const chunk of response.body) {
  buffer += decoder.decode(chunk, { stream: true });
  const frames = buffer.split('\n\n');
  buffer = frames.pop() ?? '';
  for (const frame of frames) {
    if (!frame.startsWith('data: ')) continue;
    const event = JSON.parse(frame.slice(6)) as ChatStreamEvent;
    if (event.type === 'delta') {
      firstTokenAt ??= Date.now();
      process.stdout.write(event.text);
    } else if (event.type === 'error') {
      console.error(`\n\n[error event: ${event.code}]`);
      process.exit(1);
    }
  }
}

const ttft = firstTokenAt ? firstTokenAt - started : NaN;
console.log(`\n\n— first token after ${ttft} ms, total ${Date.now() - started} ms`);
