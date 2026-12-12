/**
 * Local development server — no Vercel CLI or account needed.
 *
 *   npm run dev   →  http://localhost:3000/demo/
 *
 * - /api/chat and /api/site run the same handlers as the Vercel functions.
 * - /chatbot.js is served from dist/ (built by `vite build --watch`, see package.json).
 * - /demo/ and /examples/ are served as static files.
 *
 * Environment variables are read from .env.local (git-ignored).
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ENV_FILE = join(ROOT, '.env.local');

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
} else {
  console.warn('No .env.local found — copy .env.example to .env.local and set ANTHROPIC_API_KEY.');
}

// Imported after loading the env file so the app sees the variables.
const { getApp } = await import('../src/server/app.js');
const app = getApp();
const PORT = Number(process.env.PORT ?? 3000);

/** URL prefix → directory. Anything else is a 404, so the server never exposes .env.local. */
const STATIC_ROUTES: [prefix: string, dir: string][] = [
  ['/demo/', join(ROOT, 'demo')],
  ['/examples/', join(ROOT, 'examples')],
  ['/', join(ROOT, 'dist')], // chatbot.js
];

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.map': 'application/json; charset=utf-8',
};

function toWebRequest(req: IncomingMessage, signal: AbortSignal): Request {
  const url = `http://${req.headers.host ?? `localhost:${PORT}`}${req.url ?? '/'}`;
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  // Locally there is no proxy; expose the socket address like Vercel's x-forwarded-for.
  if (!headers.has('x-forwarded-for') && req.socket.remoteAddress) {
    headers.set('x-forwarded-for', req.socket.remoteAddress);
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  return new Request(url, {
    method: req.method ?? 'GET',
    headers,
    signal,
    ...(hasBody ? { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' } : {}),
  } as RequestInit);
}

async function sendWebResponse(response: Response, res: ServerResponse): Promise<void> {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (!response.body) {
    res.end();
    return;
  }
  for await (const chunk of response.body) res.write(chunk);
  res.end();
}

async function serveStatic(pathname: string, res: ServerResponse): Promise<void> {
  const route = STATIC_ROUTES.find(([prefix]) => pathname.startsWith(prefix));
  if (route) {
    const [prefix, dir] = route;
    let relative = decodeURIComponent(pathname.slice(prefix.length));
    if (relative === '' || relative.endsWith('/')) relative += 'index.html';
    const file = normalize(join(dir, relative));
    if (file.startsWith(dir + sep) && existsSync(file)) {
      res.writeHead(200, {
        'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(await readFile(file));
      return;
    }
  }
  if (pathname === '/') {
    res.writeHead(302, { Location: '/demo/' }).end();
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
}

const server = createServer((req, res) => {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  const handler =
    pathname === '/api/chat' ? app.chat : pathname === '/api/site' ? app.site : undefined;

  const work = handler
    ? Promise.resolve(handler(toWebRequest(req, controller.signal))).then((response) =>
        sendWebResponse(response, res),
      )
    : serveStatic(pathname, res);

  work.catch((error: unknown) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

// Rebuild dist/chatbot.js (and copy demo/ + examples/) whenever widget sources change.
const { build } = await import('vite');
await build({ mode: 'development', logLevel: 'warn', build: { watch: {} } });

server.listen(PORT, () => {
  console.log(`\n  portfolio-ai-assistant dev server → http://localhost:${PORT}/demo/\n`);
});
