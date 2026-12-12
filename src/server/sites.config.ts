import exampleContent from '../../examples/content.example.json' with { type: 'json' };
import type { SiteConfigInput } from './site-schema.js';

/**
 * ─── Registered portfolios ───────────────────────────────────────────────
 *
 * Adding a portfolio = adding one entry here. The key is the `data-site-id`
 * used in the embed snippet:
 *
 *   <script src="https://<deploy>/chatbot.js" data-site-id="my-site" defer></script>
 *
 * Every entry is validated against `siteConfigSchema` (see site-schema.ts)
 * when the server starts and in the test suite.
 */
export const SITES = {
  /** Fictional portfolio used by `demo/index.html`, local development and the eval script. */
  demo: {
    ownerName: 'Alex Rivera',
    content: { inline: exampleContent },
    allowedOrigins: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    suggestedQuestions: {
      en: [
        'What is Alex working on now?',
        'Which projects has Alex built?',
        'How can I contact Alex?',
      ],
      es: [
        '¿En qué trabaja Alex ahora?',
        '¿Qué proyectos ha hecho Alex?',
        '¿Cómo puedo contactar con Alex?',
      ],
      ko: [
        'Alex는 지금 어떤 일을 하나요?',
        'Alex가 만든 프로젝트는 무엇인가요?',
        'Alex에게 어떻게 연락하나요?',
      ],
    },
    primaryColor: '#2563eb',
    contact: { email: 'alex.rivera@example.com' },
  },
} satisfies Record<string, SiteConfigInput>;
