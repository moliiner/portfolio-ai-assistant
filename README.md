# Portfolio AI Assistant

[![CI](https://github.com/moliiner/portfolio-ai-assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/moliiner/portfolio-ai-assistant/actions/workflows/ci.yml)
![Widget size](https://img.shields.io/badge/widget-~12%20KB%20gzip-blue)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

An embeddable AI chatbot for any portfolio website. Visitors ask about the owner's experience,
projects or skills and get short answers **based only on the portfolio's own content**, in
**their own language** (English, Spanish, Korean and
Japanese included).

It takes one `<script>` tag to add. The widget has no runtime dependencies and renders in a
Shadow DOM, so it can't clash with the host page's CSS. Answers stream token by token, with a
median time to first token under one second.

**See it live:** on my own portfolio, [jmoliner-developer.es](https://www.jmoliner-developer.es),
where it answers from the site's published content. A standalone
[demo page](https://portfolio-ai-assistant-pied.vercel.app) with a fictional portfolio lets you
ask a question and check the answer against the page.

![The chat widget on jmoliner-developer.es, answering in English, Japanese and Korean](docs/demo.gif)

---

## Features

- **Grounded answers.** The model sees only the portfolio content (validated JSON). When the
  answer isn't there, it says so and points to the owner's contact details instead of guessing.
- **Multilingual.** It replies in the language of the visitor's latest message. The interface
  (greeting, suggested questions, errors) follows `data-lang`, then `<html lang>`, then
  `navigator.language`, then English.
- **Built for Korean and Japanese too.** Enter never sends a half-typed Korean or Japanese word,
  each script gets its own font order and line breaking, and answers use the polite register a
  recruiter expects.
- **Hardened against prompt injection.** Role changes, "ignore your instructions" requests and
  attempts to read the system prompt are refused. The eval suite covers all three.
- **Always a next step.** Suggested questions stay available after each answer, next to a link to
  the owner's contact page.
- **Streaming UX.** Server-Sent Events, a typing indicator, friendly errors with a retry button
  (offline, rate limited, unavailable), and a notice when an answer was cut short.
- **Accessible.** ARIA dialog and live region, full keyboard use, Escape to close, focus
  management (with a focus trap on the full-screen mobile panel), and AA contrast in light and
  dark themes, checked by tests for any primary colour.
- **Safe rendering.** A small Markdown subset (bold, lists, `http(s)` links). Everything else is
  escaped, and XSS cases are covered by tests.
- **Multi-site.** One deployment serves many portfolios. Adding one is one entry in
  [`sites.config.ts`](src/server/sites.config.ts).
- **Production basics.** CORS allow-list, per-IP rate limiting (Upstash Redis or in-memory),
  generic error messages, and optional anonymous usage logs (tokens, cost, latency; never message
  text or raw IPs).

## Architecture

```mermaid
flowchart LR
    subgraph Host["Portfolio website"]
        W["chatbot.js<br/>(Shadow DOM widget)"]
    end

    subgraph Vercel["Vercel (Node functions)"]
        S["GET /api/site<br/>public site settings"]
        C["POST /api/chat<br/>validate · CORS · rate limit"]
        P["System prompt builder<br/>(pure, tested)"]
        L["Content loader<br/>TTL cache + stale fallback"]
    end

    J[("content.json<br/>(public URL)")]
    R[("Upstash Redis<br/>rate limit")]
    A["Claude API<br/>claude-haiku-5-5"]

    W -- "settings" --> S
    W -- "messages + lang" --> C
    C -- "SSE token stream" --> W
    C --> R
    C --> L --> J
    L --> P --> C
    C -- "cached system prompt + history" --> A
```

**Request flow for `/api/chat`:** parse the body (16 KB max) → look up the site → check the
origin against the site's allow-list → validate with zod (500 characters per message, last 10
messages kept) → rate limit by hashed IP → load the content (cached) → stream from Claude. The
server waits for the first token before it sends `200`, so an upstream failure becomes a clean
`503` the widget can retry, not a broken stream.

## Technical decisions

| Decision                                               | Why                                                                                                                                                                                                                                     |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **No RAG**                                             | A portfolio is a few thousand tokens. The whole thing fits in context, so a vector store would only add cost, latency and retrieval misses. The model always sees everything, which is what makes "I don't know" reliable.              |
| **Prompt caching**                                     | The system prompt and content are identical for every visitor of a site, so they are cached (`cache_control: ephemeral`). After the first request they are billed at 10% of the input price and the time to first token drops.          |
| **Language hint as a mid-conversation system message** | The interface language is sent as a short operator note after the history, not inside the system prompt. The cached prefix stays identical across languages, and the model still answers in the language the visitor actually wrote in. |
| **Claude Haiku 5.5, thinking disabled, effort `low`**  | Short factual answers over a small, fixed context don't need reasoning. This keeps cost and latency low.                                                                                                                                |
| **Shadow DOM, vanilla TypeScript**                     | Host pages can't break the widget's styles, and the widget can't leak styles into them. No framework means a ~12 KB gzip bundle; the build fails above 30 KB.                                                                           |
| **A zod-free protocol module**                         | Request and stream types live in [`protocol.ts`](src/shared/protocol.ts) with no imports, so server-side validation code never reaches the browser bundle.                                                                              |
| **SSE over `fetch`**                                   | Streaming starts immediately and the protocol is small: `delta`, `done` (with a `truncated` flag) and `error` events.                                                                                                                   |
| **Content fetched from a URL**                         | The owner updates their portfolio JSON without redeploying. A 10-minute in-memory cache keeps it fast, and the last valid version is served if the URL fails or returns invalid JSON.                                                   |
| **Brevity in the prompt, not only `max_tokens`**       | The prompt asks for about 80 words. `max_tokens` (400) is a safety net, and when it is hit the widget says the answer was cut short.                                                                                                    |

## Cost

Measured with the [eval suite](#quality) on Claude Haiku 5.5 ($0.10 / $0.50 per million input /
output tokens; cache reads at $0.01):

|                                | Tokens              | Cost                  |
| ------------------------------ | ------------------- | --------------------- |
| Cached system prompt + content | ~2,400 (cache read) | $0.000024             |
| New input (question + history) | ~65                 | $0.0000065            |
| Answer                         | ~125                | $0.0000625            |
| **Per message (cache warm)**   |                     | **≈ $0.00007–0.0001** |
| **Per 1,000 messages**         |                     | **≈ $0.07–0.11**      |

The first request after the cache expires also writes the cache (~2,400 tokens at $0.125 per
million, about $0.0003). Longer conversations cost slightly more because history is resent, but
only the last 10 messages are kept.

## Quality

- **226 unit tests** (Vitest) for the prompt builder, content schema, content loader, CORS, rate
  limiters, request validation, chat handler, SSE parser, Markdown renderer (including XSS),
  colour contrast, language detection and the widget UI (happy-dom).
- **Eval suite:** [`scripts/eval.ts`](scripts/eval.ts) sends 24 questions to a running endpoint
  and checks the answers with simple rules: grounded facts in four languages, replying in the
  visitor's language, unknown answers, off-topic questions and prompt injection. Latest run:
  **24/24 passed**, median time to first token 541 ms
  ([sample report](docs/eval-report-sample.md)).
- **CI** runs typecheck, ESLint, Prettier, the JSON Schema check, the tests and the build on
  every push.

Known limitation: a small model can occasionally misspell a proper noun. This is rare, and the
facts themselves stay correct.

## Add it to a portfolio in 3 steps

**1. Write your content** as JSON that follows
[`schema/portfolio-content.schema.json`](schema/portfolio-content.schema.json) (profile,
experience, education, certifications, projects, skills, languages, contact, optional FAQs).
Publish it at any public URL. [`examples/content.example.json`](examples/content.example.json)
is a complete example.

**2. Register the site** in [`src/server/sites.config.ts`](src/server/sites.config.ts) and
deploy:

```ts
myportfolio: {
  ownerName: 'Jane Doe',
  content: { url: 'https://janedoe.dev/content.json' },
  allowedOrigins: ['https://janedoe.dev', 'https://www.janedoe.dev'],
  suggestedQuestions: {
    en: ['What does Jane work on?', 'Which projects is she proud of?'],
    es: ['¿En qué trabaja Jane?', '¿De qué proyectos está más orgullosa?'],
    ko: ['Jane은 어떤 일을 하나요?', '가장 자랑스러운 프로젝트는 무엇인가요?'],
    ja: ['Janeはどんな仕事をしていますか？', '代表的なプロジェクトを教えてください'],
  },
  primaryColor: '#2563eb',
  contact: { email: 'jane@janedoe.dev' },
},
```

**3. Add the script tag** to the portfolio's HTML:

```html
<script
  src="https://<your-deployment>/chatbot.js"
  data-site-id="myportfolio"
  data-lang="auto"
  data-theme="auto"
  defer
></script>
```

| Attribute      | Values                         | Default  |
| -------------- | ------------------------------ | -------- |
| `data-site-id` | the key in `sites.config.ts`   | required |
| `data-lang`    | `auto`, `en`, `es`, `ko`, `ja` | `auto`   |
| `data-theme`   | `auto`, `light`, `dark`        | `auto`   |

The page can also control the widget through `window.PortfolioAssistant`: `open()`, `close()`,
`toggle()`, `ask(question)`, `setLanguage(lang)` and `setTheme(theme)`. Call the last two when the page has its own
language or theme switch.

If the site uses a Content Security Policy, allow the deployment's origin in `script-src` and
`connect-src`.

> Want the portfolio itself in several languages? `npm run translate -- examples/content.example.json --langs es,ko`
> translates the prose fields (names, dates and technologies stay as they are) and validates the
> result.

## Deploy on Vercel

1. Fork this repository and import it in Vercel. `vercel.json` already sets the build command,
   the output directory and the function limits.
2. Add the environment variables below, at least `ANTHROPIC_API_KEY` and `IP_HASH_SALT`.
3. Optional but recommended: add the **Upstash for Redis** integration from the Vercel
   Marketplace. It injects `KV_REST_API_URL` and `KV_REST_API_TOKEN`, and rate limiting becomes
   global instead of per instance.
4. Deploy. `/` redirects to the demo; the widget is served at `/chatbot.js`.

Also set a monthly spend limit in the Claude Console. CORS only stops other websites from using
the endpoint from a browser; it isn't authentication. Rate limiting and the spend limit are what
cap abuse.

## Environment variables

All of them are documented in [`.env.example`](.env.example).

| Variable                                              | Purpose                                                                                             | Default             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------- |
| `ANTHROPIC_API_KEY`                                   | Claude API key (server only)                                                                        | required            |
| `CHAT_MAX_TOKENS`                                     | Maximum tokens per answer                                                                           | `400`               |
| `CONTENT_CACHE_TTL_SECONDS`                           | How long fetched content is cached                                                                  | `600`               |
| `RATE_LIMIT_MAX_REQUESTS`                             | Requests allowed per IP per window                                                                  | `20`                |
| `RATE_LIMIT_WINDOW_SECONDS`                           | Rate limit window                                                                                   | `600`               |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Redis rate limiting (`KV_REST_API_URL` / `KV_REST_API_TOKEN` from the Vercel integration also work) | in-memory fallback  |
| `ANALYTICS_LOGGING`                                   | Log anonymous usage (language, tokens, cost, latency)                                               | `false`             |
| `IP_HASH_SALT`                                        | Salt for hashing IPs used as rate-limit keys                                                        | random per instance |

## Local development

Requires Node.js 20.19 or later.

```bash
npm install
cp .env.example .env.local     # then add your ANTHROPIC_API_KEY
npm run dev                    # http://localhost:3000/demo/
```

| Command                                                | What it does                                                               |
| ------------------------------------------------------ | -------------------------------------------------------------------------- |
| `npm run dev`                                          | API + demo page + widget rebuilt on save                                   |
| `npm run ask -- "What projects are listed?" --lang es` | Ask one question from the terminal and stream the answer                   |
| `npm run prompt`                                       | Print the system prompt the model receives                                 |
| `npm run eval`                                         | Run the eval suite against `localhost:3000` (`--url` for another endpoint) |
| `npm run translate`                                    | Translate a content file into other languages                              |
| `npm run check`                                        | Typecheck, lint, format check, schema check and tests                      |
| `npm run build`                                        | Build `dist/chatbot.js` and the static pages                               |

## Project structure

```
api/                 Vercel functions: /api/chat and /api/site
src/server/          Chat handler, prompt builder, Claude client, CORS, rate limiting, content loader
src/shared/          Content schema (zod), request protocol, languages
src/widget/          Embeddable widget: UI, i18n, SSE parser, safe Markdown, storage
schema/              Generated JSON Schema for portfolio content
examples/            Fictional example content (EN, ES, KO, JA)
scripts/             eval, ask, prompt, translate, schema generation
demo/                Demo page: a fictional portfolio built from examples/
tests/               Vitest unit tests
```

## License

[MIT](LICENSE)
