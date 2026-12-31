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
      ja: [
        'Alexは現在どんな仕事をしていますか？',
        'Alexが作ったプロジェクトを教えてください',
        'Alexに連絡するにはどうすればよいですか？',
      ],
    },
    primaryColor: '#0f6b4f',
    contact: { email: 'alex.rivera@example.com' },
  },

  /** Javier Moliner's portfolio (ASP.NET Core site, content served from its wwwroot). */
  'javier-moliner': {
    ownerName: 'Javier Moliner',
    // Served from the ASP.NET site's wwwroot/content.json.
    content: { url: 'https://www.jmoliner-developer.es/content.json' },
    allowedOrigins: [
      'https://www.jmoliner-developer.es',
      // Local development of the ASP.NET site (dotnet run).
      'http://localhost:5191',
      'https://localhost:7291',
    ],
    suggestedQuestions: {
      en: [
        'What experience does Javier have?',
        'What data projects has Javier built?',
        'Is Javier available for work?',
      ],
      es: [
        '¿Qué experiencia tiene Javier?',
        '¿Qué proyectos de datos ha hecho Javier?',
        '¿Está Javier disponible para trabajar?',
      ],
      ko: [
        'Javier는 어떤 경력이 있나요?',
        'Javier가 만든 데이터 프로젝트는 무엇인가요?',
        '비자와 근무 가능 시기를 알려 주세요',
      ],
      ja: [
        'Javierの職務経験を教えてください',
        'どのようなデータ関連のプロジェクトがありますか？',
        '日本での勤務は可能ですか？',
      ],
    },
    primaryColor: '#1d4ed8', // the site's own --accent
    contact: { email: 'jamolnav@gmail.com', url: 'https://www.jmoliner-developer.es/Contact' },
  },
} satisfies Record<string, SiteConfigInput>;
