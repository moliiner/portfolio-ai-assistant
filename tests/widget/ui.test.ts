// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicSiteConfig } from '../../src/shared/protocol.js';
import { ChatWidget } from '../../src/widget/ui.js';

const site: PublicSiteConfig = {
  siteId: 'demo',
  ownerName: 'Alex Rivera',
  primaryColor: '#2563eb',
  suggestedQuestions: {
    en: ['What is Alex working on?', 'How can I contact Alex?'],
    es: ['¿En qué trabaja Alex?'],
    ko: ['Alex는 무엇을 하나요?'],
  },
  contact: { email: 'alex.rivera@example.com' },
};

function sse(...frames: object[]): Response {
  const body = frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join('');
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}

/** Fake backend: /api/site returns the site, /api/chat answers with the given response. */
function fakeFetch(chat: () => Response | Promise<Response>) {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/site')) return Response.json(site);
    return chat();
  });
}

let widget: ChatWidget | undefined;

async function setup(chat: () => Response | Promise<Response> = () => sse()) {
  const fetchFn = fakeFetch(chat);
  widget = new ChatWidget(
    { siteId: 'demo', apiBase: 'https://api.example.app', lang: 'en', theme: 'light' },
    { fetchFn, storage: undefined },
  );
  widget.mount();
  await vi.waitFor(() => expect(fetchFn).toHaveBeenCalled());
  await flush();
  const root = widget.host.shadowRoot as ShadowRoot;
  const $ = <T extends Element = HTMLElement>(selector: string) =>
    root.querySelector(selector) as T;
  return { widget, root, $, fetchFn };
}

/** Lets pending promises (fetch, stream reads) settle. */
async function flush(times = 5) {
  for (let i = 0; i < times; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  widget?.destroy();
  widget = undefined;
});

describe('ChatWidget', () => {
  it('renders inside a Shadow DOM, not in the host page', async () => {
    const { root } = await setup();
    expect(document.body.querySelector('.launcher')).toBeNull();
    expect(root.querySelector('.launcher')).not.toBeNull();
  });

  it('labels the launcher with the owner name and toggles the dialog', async () => {
    const { $ } = await setup();
    const launcher = $<HTMLButtonElement>('.launcher');
    const panel = $('[role="dialog"]');

    expect(launcher.getAttribute('aria-label')).toBe('Open chat: ask about Alex Rivera');
    expect(panel.hidden).toBe(true);

    launcher.click();
    expect(panel.hidden).toBe(false);
    expect(launcher.getAttribute('aria-expanded')).toBe('true');
    expect(panel.getAttribute('aria-labelledby')).toBe('paa-title');
    expect($('#paa-title').textContent).toBe('Ask about Alex Rivera');
  });

  it('keeps the panel visible until its closing animation ends', async () => {
    const { widget, $ } = await setup();
    widget.open();
    const panel = $('[role="dialog"]');
    vi.stubGlobal('getComputedStyle', () => ({ animationName: 'paa-panel-out' }));
    try {
      widget.close();
      expect(widget.isOpen).toBe(false);
      expect(panel.hidden).toBe(false);
      expect(panel.classList.contains('closing')).toBe(true);

      panel.dispatchEvent(new Event('animationend'));
      expect(panel.hidden).toBe(true);
      expect(panel.classList.contains('closing')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the greeting, suggested questions and the AI disclaimer when opened', async () => {
    const { widget, $, root } = await setup();
    widget.open();

    expect($('.message.assistant').textContent).toContain("Ask me about Alex Rivera's experience");
    const suggestions = [...root.querySelectorAll('.suggestion')].map((b) => b.textContent);
    expect(suggestions).toEqual(site.suggestedQuestions.en);
    expect($('#paa-disclaimer').textContent).toBe(
      'AI-generated answers. They may contain mistakes.',
    );
  });

  it('moves focus into the panel on open and back to the launcher on Escape', async () => {
    const { widget, $, root } = await setup();
    widget.open();
    expect(root.activeElement).toBe($('textarea'));

    $('[role="dialog"]').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(widget.isOpen).toBe(false);
    expect(root.activeElement).toBe($('.launcher'));
  });

  it('streams an answer into an assistant bubble with safe Markdown', async () => {
    const { widget, $, root, fetchFn } = await setup(() =>
      sse(
        { type: 'delta', text: 'Alex built **TrailMate** ' },
        { type: 'delta', text: '<img src=x onerror=alert(1)>' },
        { type: 'done', truncated: false },
      ),
    );
    widget.open();
    const input = $<HTMLTextAreaElement>('textarea');
    input.value = 'Which projects?';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();

    const bubbles = root.querySelectorAll('.message');
    const answer = bubbles[bubbles.length - 1] as HTMLElement;
    expect(root.querySelector('.message.user')?.textContent).toContain('Which projects?');
    expect(answer.querySelector('strong')?.textContent).toBe('TrailMate');
    expect(answer.querySelector('img')).toBeNull();
    expect(answer.textContent).toContain('<img src=x onerror=alert(1)>');

    const body = JSON.parse(String(fetchFn.mock.calls.at(-1)?.[1]?.body)) as { lang: string };
    expect(body).toMatchObject({ siteId: 'demo', lang: 'en' });
    // Suggestions disappear once the conversation has started.
    expect(root.querySelector('.suggestion')).toBeNull();
  });

  it('does not send on Enter while an IME composition is active (Korean input)', async () => {
    const { widget, $, fetchFn } = await setup();
    widget.open();
    const input = $<HTMLTextAreaElement>('textarea');
    input.value = '안녕';
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }),
    );
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1); // only the /api/site call
  });

  it('shows a friendly rate-limit error with a working retry button', async () => {
    let calls = 0;
    const { widget, $, root } = await setup(() => {
      calls++;
      return calls === 1
        ? Response.json({ error: 'rate_limited', retryAfter: 120 }, { status: 429 })
        : sse({ type: 'delta', text: 'Here you go.' }, { type: 'done', truncated: false });
    });
    widget.open();
    ($('.suggestion') as HTMLButtonElement).click();
    await flush();

    const alert = $('[role="alert"]');
    expect(alert.textContent).toContain('Please try again in 2 min.');

    ($('.retry') as HTMLButtonElement).click();
    await flush();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.textContent).toContain('Here you go.');
  });

  it('reports a network failure as an error, not as a silent empty answer', async () => {
    const { widget, $ } = await setup(() => {
      throw new TypeError('Failed to fetch');
    });
    widget.open();
    ($('.suggestion') as HTMLButtonElement).click();
    await flush();
    expect($('[role="alert"]').textContent).toMatch(/Couldn't reach the assistant|offline/);
  });

  it('switches the UI language at runtime', async () => {
    const { widget, $, root } = await setup();
    widget.open();
    widget.setLanguage('ko');
    expect($('#paa-disclaimer').textContent).toBe(
      'AI가 생성한 답변입니다. 오류가 있을 수 있습니다.',
    );
    expect([...root.querySelectorAll('.suggestion')].map((b) => b.textContent)).toEqual(
      site.suggestedQuestions.ko,
    );
    expect(widget.host.lang).toBe('ko');
  });

  it('shows a loading indicator while the site settings are loading', () => {
    widget = new ChatWidget(
      { siteId: 'demo', apiBase: 'https://api.example.app', lang: 'en', theme: 'light' },
      { fetchFn: () => new Promise<Response>(() => undefined), storage: undefined },
    );
    widget.mount();
    widget.open();
    const root = widget.host.shadowRoot as ShadowRoot;
    expect(root.querySelector('.typing')).not.toBeNull();
    expect(root.querySelector('.messages')?.getAttribute('aria-busy')).toBe('true');
  });

  it('does not show a loading indicator once loading the site settings has failed', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes('/api/site')
        ? Response.json({ error: 'forbidden_origin' }, { status: 403 })
        : sse({ type: 'delta', text: 'Hi!' }, { type: 'done', truncated: false }),
    );
    widget = new ChatWidget(
      { siteId: 'demo', apiBase: 'https://api.example.app', lang: 'en', theme: 'light' },
      { fetchFn, storage: undefined },
    );
    widget.mount();
    widget.open();
    await flush();
    const root = widget.host.shadowRoot as ShadowRoot;
    expect(root.querySelector('.error')).not.toBeNull();
    expect(root.querySelector('.typing')).toBeNull();
    expect(root.querySelector('.messages')?.getAttribute('aria-busy')).toBe('false');
  });

  it('traps Tab focus inside the panel on phones (full-screen modal)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      const { widget, $, root } = await setup();
      widget.open();
      const panel = $('[role="dialog"]');
      const resetButton = root.querySelector<HTMLElement>('.header .icon-button');
      const suggestions = root.querySelectorAll<HTMLElement>('.suggestion');
      const lastSuggestion = suggestions[suggestions.length - 1];

      // Shift+Tab from the first control wraps to the last one, and vice versa.
      resetButton?.focus();
      panel.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }),
      );
      const last = root.activeElement;
      expect(last).not.toBe(resetButton);
      expect(panel.contains(last)).toBe(true);

      (last as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
      );
      expect(root.activeElement).toBe(resetButton);
      expect(lastSuggestion).toBeDefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('disables sending for empty input and shows the counter near the limit', async () => {
    const { widget, $ } = await setup();
    widget.open();
    const input = $<HTMLTextAreaElement>('textarea');
    const send = $<HTMLButtonElement>('.send');
    expect(send.disabled).toBe(true);
    expect(input.maxLength).toBe(500);

    input.value = 'x'.repeat(450);
    input.dispatchEvent(new Event('input'));
    expect(send.disabled).toBe(false);
    expect($('#paa-counter').textContent).toBe('50 characters left');
  });
});
