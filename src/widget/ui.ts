import type { Language } from '../shared/languages.js';
import {
  MAX_USER_MESSAGE_CHARS,
  type ChatMessage,
  type PublicSiteConfig,
} from '../shared/protocol.js';
import {
  ChatClientError,
  fetchSiteConfig,
  streamChat,
  type ClientErrorKind,
} from './api-client.js';
import { accentOn, readableTextOn } from './color.js';
import { format, STRINGS, type UiStrings } from './i18n/index.js';
import { renderMarkdown } from './markdown.js';
import { createHistoryStore, type HistoryStore } from './storage.js';
import { STYLES } from './styles.js';

export type Theme = 'auto' | 'light' | 'dark';

export interface WidgetConfig {
  siteId: string;
  /** Origin of the deployment serving chatbot.js and the API, e.g. "https://assistant.example.app". */
  apiBase: string;
  lang: Language;
  theme: Theme;
}

export interface WidgetDeps {
  fetchFn?: typeof fetch;
  storage?: Storage | undefined;
}

const DEFAULT_PRIMARY = '#2563eb';
/** Counter appears when this many characters are left. */
const COUNTER_THRESHOLD = 100;

const PALETTES = {
  light: {
    bg: '#ffffff',
    surface: '#f1f3f5',
    text: '#111827',
    muted: '#4b5563',
    border: '#d1d5db',
    errorBg: '#fef2f2',
    errorText: '#991b1b',
    errorBorder: '#fecaca',
  },
  dark: {
    bg: '#18181b',
    surface: '#27272a',
    text: '#f4f4f5',
    muted: '#a1a1aa',
    border: '#3f3f46',
    errorBg: '#450a0a',
    errorText: '#fecaca',
    errorBorder: '#7f1d1d',
  },
} as const;

const ICONS = {
  launcher:
    '<svg viewBox="0 0 512 512" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="paa-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6D5BFF"/><stop offset="1" stop-color="#22B8CF"/></linearGradient>' +
    '<linearGradient id="paa-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E8ECFF"/></linearGradient>' +
    '<filter id="paa-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#1B1464" flood-opacity="0.28"/></filter>' +
    '</defs>' +
    '<rect width="512" height="512" rx="112" fill="url(#paa-bg)"/>' +
    '<g filter="url(#paa-shadow)">' +
    '<line x1="256" y1="138" x2="256" y2="96" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round"/>' +
    '<circle cx="256" cy="88" r="20" fill="#FFD166"/>' +
    '<path d="M150 138H362A58 58 0 0 1 420 196V318A58 58 0 0 1 362 376H232L168 428L176 376H150A58 58 0 0 1 92 318V196A58 58 0 0 1 150 138Z" fill="url(#paa-face)"/>' +
    '<rect x="70" y="222" width="26" height="72" rx="13" fill="#FFFFFF"/>' +
    '<rect x="416" y="222" width="26" height="72" rx="13" fill="#FFFFFF"/>' +
    '</g>' +
    '<rect x="136" y="190" width="240" height="124" rx="62" fill="#1E1B4B"/>' +
    '<circle cx="204" cy="244" r="22" fill="#5EEAD4"/><circle cx="308" cy="244" r="22" fill="#5EEAD4"/>' +
    '<circle cx="212" cy="236" r="7" fill="#FFFFFF" opacity="0.85"/><circle cx="316" cy="236" r="7" fill="#FFFFFF" opacity="0.85"/>' +
    '<path d="M226 280Q256 302 286 280" fill="none" stroke="#5EEAD4" stroke-width="10" stroke-linecap="round"/>' +
    '<circle cx="226" cy="344" r="9" fill="#6D5BFF"/><circle cx="256" cy="344" r="9" fill="#6D5BFF" opacity="0.7"/><circle cx="286" cy="344" r="9" fill="#6D5BFF" opacity="0.45"/>' +
    '</svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  reset:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
};

interface ErrorState {
  kind: ClientErrorKind;
  retryAfter?: number | undefined;
  /** Whether "Retry" re-sends the conversation (false for config errors). */
  canResend: boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  html?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (html !== undefined) node.innerHTML = html; // only for trusted static markup (icons)
  return node;
}

/** Text a screen reader should hear for a Markdown answer, without Markdown syntax. */
function plainText(markdown: string): string {
  const scratch = document.createElement('div');
  scratch.innerHTML = renderMarkdown(markdown);
  return scratch.textContent ?? markdown;
}

/**
 * The chat widget. All DOM lives in a Shadow DOM attached to one host element.
 *
 * Accessibility notes:
 * - The panel is a non-modal dialog labelled by its title; Escape closes it and
 *   focus returns to the launcher. On phones it is full screen and traps Tab
 *   focus like a modal.
 * - Streaming text is NOT announced chunk by chunk. A hidden live region
 *   announces "typing…" and then the full answer once, or the error message.
 * - Every control is a native <button>/<textarea>, so keyboard support is built in.
 */
export class ChatWidget {
  readonly host: HTMLElement;
  private readonly shadow: ShadowRoot;
  private readonly root: HTMLDivElement;
  private readonly launcher: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly title: HTMLHeadingElement;
  private readonly resetButton: HTMLButtonElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly messages: HTMLDivElement;
  private readonly form: HTMLFormElement;
  private readonly inputLabel: HTMLLabelElement;
  private readonly input: HTMLTextAreaElement;
  private readonly sendButton: HTMLButtonElement;
  private readonly counter: HTMLSpanElement;
  private readonly disclaimer: HTMLParagraphElement;
  private readonly announcer: HTMLDivElement;

  private readonly fetchFn: typeof fetch;
  private readonly store: HistoryStore;
  private strings: UiStrings;
  private site: PublicSiteConfig | undefined;
  private siteLoading = false;
  private history: ChatMessage[];
  private streaming: { text: string; controller: AbortController } | undefined;
  private lastTruncated = false;
  private error: ErrorState | undefined;
  private darkQuery: MediaQueryList | undefined;

  constructor(
    private readonly config: WidgetConfig,
    deps: WidgetDeps = {},
  ) {
    this.fetchFn = deps.fetchFn ?? ((...args) => fetch(...args));
    this.store = createHistoryStore(deps.storage, config.siteId);
    this.strings = STRINGS[config.lang];
    this.history = this.store.load();
    // An unanswered question from a previous page would be stuck: drop it.
    while (this.history.at(-1)?.role === 'user') this.history.pop();

    this.host = el('div', { 'data-portfolio-ai-assistant': '' });
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const style = el('style');
    style.textContent = STYLES;
    this.root = el('div', { class: 'root' });

    this.launcher = el(
      'button',
      { class: 'launcher', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'paa-panel' },
      ICONS.launcher,
    );

    this.panel = el('section', {
      class: 'panel',
      id: 'paa-panel',
      role: 'dialog',
      'aria-modal': 'false',
      'aria-labelledby': 'paa-title',
    });
    this.panel.hidden = true;

    const header = el('div', { class: 'header' });
    this.title = el('h2', { id: 'paa-title' });
    this.resetButton = el('button', { class: 'icon-button', type: 'button' }, ICONS.reset);
    this.closeButton = el('button', { class: 'icon-button', type: 'button' }, ICONS.close);
    header.append(this.title, this.resetButton, this.closeButton);

    this.messages = el('div', {
      class: 'messages',
      role: 'log',
      'aria-live': 'off',
      tabindex: '0',
    });

    this.form = el('form', { class: 'composer' });
    this.inputLabel = el('label', { class: 'sr-only', for: 'paa-input' });
    this.input = el('textarea', {
      id: 'paa-input',
      rows: '1',
      maxlength: String(MAX_USER_MESSAGE_CHARS),
      'aria-describedby': 'paa-counter paa-disclaimer',
    });
    this.sendButton = el('button', { class: 'send', type: 'submit' }, ICONS.send);
    this.form.append(this.inputLabel, this.input, this.sendButton);

    const footer = el('div', { class: 'footer' });
    this.disclaimer = el('p', { id: 'paa-disclaimer' });
    this.counter = el('span', { class: 'counter', id: 'paa-counter', 'aria-live': 'polite' });
    footer.append(this.disclaimer, this.counter);

    this.announcer = el('div', { class: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });

    this.panel.append(header, this.messages, this.form, footer);
    this.root.append(this.launcher, this.panel, this.announcer);
    this.shadow.append(style, this.root);

    this.bindEvents();
    this.applyStrings();
    this.applyTheme();
    this.updateComposer();
  }

  /** Inserts the widget in the page and loads the site settings. */
  mount(parent: HTMLElement = document.body): void {
    parent.append(this.host);
    void this.loadSite();
  }

  get isOpen(): boolean {
    return this.host.hasAttribute('data-open');
  }

  open(): void {
    if (this.isOpen) return;
    this.panel.classList.remove('closing');
    this.panel.hidden = false;
    this.host.setAttribute('data-open', '');
    this.launcher.setAttribute('aria-expanded', 'true');
    if (!this.site && !this.error) void this.loadSite();
    this.renderMessages();
    this.input.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.host.removeAttribute('data-open');
    this.launcher.setAttribute('aria-expanded', 'false');
    this.launcher.focus();
    this.hidePanelAnimated();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  setLanguage(lang: Language): void {
    this.config.lang = lang;
    this.strings = STRINGS[lang];
    this.applyStrings();
    this.renderMessages();
  }

  destroy(): void {
    this.streaming?.controller.abort();
    this.darkQuery?.removeEventListener('change', this.onSchemeChange);
    this.host.remove();
  }

  // ─── Setup ────────────────────────────────────────────────────────────────

  private bindEvents(): void {
    this.launcher.addEventListener('click', () => this.toggle());
    this.closeButton.addEventListener('click', () => this.close());
    this.resetButton.addEventListener('click', () => this.resetConversation());

    this.panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.close();
      } else if (event.key === 'Tab' && this.isFullScreen()) {
        this.trapFocus(event);
      }
    });

    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.submit(this.input.value);
    });

    this.input.addEventListener('keydown', (event) => {
      // Enter sends, Shift+Enter adds a line. `isComposing` keeps Korean/Japanese
      // IME input working: Enter there confirms the syllable, it must not send.
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        this.submit(this.input.value);
      }
    });
    this.input.addEventListener('input', () => this.updateComposer());
  }

  private async loadSite(): Promise<void> {
    if (this.siteLoading) return;
    this.siteLoading = true;
    try {
      this.site = await fetchSiteConfig(this.config.apiBase, this.config.siteId, this.fetchFn);
      if (this.error?.kind === 'config') this.error = undefined;
    } catch (error) {
      this.error = {
        kind: error instanceof ChatClientError ? error.kind : 'config',
        canResend: false,
      };
    } finally {
      this.siteLoading = false;
    }
    this.applyStrings();
    this.applyTheme();
    if (this.isOpen) this.renderMessages();
  }

  private readonly onSchemeChange = () => this.applyTheme();

  private applyTheme(): void {
    if (this.config.theme === 'auto' && !this.darkQuery && typeof matchMedia === 'function') {
      this.darkQuery = matchMedia('(prefers-color-scheme: dark)');
      this.darkQuery.addEventListener('change', this.onSchemeChange);
    }
    const dark =
      this.config.theme === 'dark' || (this.config.theme === 'auto' && !!this.darkQuery?.matches);
    const palette = PALETTES[dark ? 'dark' : 'light'];
    const primary = this.site?.primaryColor ?? DEFAULT_PRIMARY;

    const vars: Record<string, string> = {
      '--paa-primary': primary,
      '--paa-on-primary': readableTextOn(primary),
      '--paa-bg': palette.bg,
      '--paa-surface': palette.surface,
      '--paa-text': palette.text,
      '--paa-muted': palette.muted,
      '--paa-border': palette.border,
      '--paa-error-bg': palette.errorBg,
      '--paa-error-text': palette.errorText,
      '--paa-error-border': palette.errorBorder,
      // Brand colour for accents only where it keeps 3:1 contrast with the background.
      '--paa-accent': accentOn(palette.bg, primary, palette.muted),
      '--paa-focus': accentOn(palette.bg, primary, palette.text),
    };
    for (const [name, value] of Object.entries(vars)) this.root.style.setProperty(name, value);
    this.root.dataset.theme = dark ? 'dark' : 'light';
  }

  private applyStrings(): void {
    const s = this.strings;
    const name = this.site?.ownerName;

    this.host.lang = this.config.lang;
    this.launcher.setAttribute(
      'aria-label',
      name ? format(s.openChat, { name }) : s.openChatGeneric,
    );
    this.title.textContent = name ? format(s.title, { name }) : s.assistant;
    this.resetButton.setAttribute('aria-label', s.newConversation);
    this.resetButton.title = s.newConversation;
    this.closeButton.setAttribute('aria-label', s.closeChat);
    this.closeButton.title = s.closeChat;
    this.messages.setAttribute('aria-label', this.title.textContent);
    this.inputLabel.textContent = s.inputLabel;
    this.input.placeholder = s.inputPlaceholder;
    this.sendButton.setAttribute('aria-label', s.send);
    this.disclaimer.textContent = s.disclaimer;
    this.updateComposer();
  }

  // ─── Conversation ─────────────────────────────────────────────────────────

  private submit(raw: string): void {
    const text = raw.trim().slice(0, MAX_USER_MESSAGE_CHARS);
    if (!text || this.streaming) return;
    this.input.value = '';
    this.history.push({ role: 'user', content: text });
    this.store.save(this.history);
    void this.requestAnswer();
  }

  private async requestAnswer(): Promise<void> {
    const controller = new AbortController();
    this.streaming = { text: '', controller };
    this.error = undefined;
    this.lastTruncated = false;
    this.announce(this.strings.typing);
    this.renderMessages();
    this.updateComposer();

    try {
      const { truncated } = await streamChat({
        apiBase: this.config.apiBase,
        body: { siteId: this.config.siteId, lang: this.config.lang, messages: this.history },
        signal: controller.signal,
        fetchFn: this.fetchFn,
        onDelta: (chunk) => {
          if (!this.streaming) return;
          this.streaming.text += chunk;
          this.updateStreamingBubble();
        },
      });
      const answer = this.streaming.text.trim();
      this.history.push({ role: 'assistant', content: answer });
      this.store.save(this.history);
      this.lastTruncated = truncated;
      this.streaming = undefined;
      this.renderMessages();
      this.announce(`${this.strings.assistant}: ${plainText(answer)}`);
    } catch (error) {
      if (controller.signal.aborted) return; // conversation reset or widget destroyed
      this.streaming = undefined;
      this.error =
        error instanceof ChatClientError
          ? { kind: error.kind, retryAfter: error.retryAfter, canResend: true }
          : { kind: 'generic', canResend: true };
      this.renderMessages();
      this.announce(this.errorMessage(this.error));
    } finally {
      this.updateComposer();
    }
  }

  private retry(): void {
    if (this.error?.canResend && this.history.at(-1)?.role === 'user') {
      void this.requestAnswer();
    } else {
      this.error = undefined;
      void this.loadSite();
    }
  }

  private resetConversation(): void {
    this.streaming?.controller.abort();
    this.streaming = undefined;
    this.history = [];
    this.error = this.error?.kind === 'config' ? this.error : undefined;
    this.lastTruncated = false;
    this.store.clear();
    this.renderMessages();
    this.updateComposer();
    this.input.focus();
  }

  // ─── Rendering ────────────────────────────────────────────────────────────

  private renderMessages(): void {
    const s = this.strings;
    const nodes: HTMLElement[] = [];

    if (this.site) {
      nodes.push(this.bubble('assistant', format(s.greeting, { name: this.site.ownerName })));

      const suggestions = this.site.suggestedQuestions[this.config.lang] ?? [];
      if (this.history.length === 0 && !this.streaming && suggestions.length > 0) {
        const list = el('ul', { class: 'suggestions', 'aria-label': s.suggestionsLabel });
        for (const question of suggestions) {
          const button = el('button', { class: 'suggestion', type: 'button' });
          button.textContent = question;
          button.addEventListener('click', () => this.submit(question));
          const item = el('li');
          item.append(button);
          list.append(item);
        }
        nodes.push(list);
      }
    }

    for (const message of this.history) nodes.push(this.bubble(message.role, message.content));

    if (this.lastTruncated) {
      const notice = el('p', { class: 'notice' });
      notice.textContent = s.truncated;
      nodes.push(notice);
    }

    if (this.streaming) {
      nodes.push(
        this.streaming.text
          ? this.bubble('assistant', this.streaming.text, 'streaming')
          : this.typingIndicator(),
      );
    }

    if (this.error) {
      nodes.push(this.errorBlock(this.error));
    } else if (this.siteLoading && !this.streaming) {
      // Site settings still loading (first ~100 ms): show activity, not an empty panel.
      nodes.push(this.typingIndicator());
    }

    this.messages.replaceChildren(...nodes);
    this.messages.setAttribute('aria-busy', String(this.siteLoading));
    this.scrollToBottom();
  }

  private typingIndicator(): HTMLElement {
    return el(
      'div',
      { class: 'message assistant typing', 'aria-hidden': 'true' },
      '<span></span><span></span><span></span>',
    );
  }

  /**
   * Plays the closing animation, then hides the panel. Without an animation
   * (reduced motion, or no CSS animations) it is hidden right away.
   */
  private hidePanelAnimated(): void {
    const hide = () => {
      if (this.isOpen) return; // reopened while closing
      this.panel.classList.remove('closing');
      this.panel.hidden = true;
    };
    this.panel.classList.add('closing');
    const animation = getComputedStyle(this.panel).animationName;
    if (!animation || animation === 'none') {
      hide();
      return;
    }
    const finish = (event?: Event) => {
      if (event && event.target !== this.panel) return; // an animation inside the panel
      clearTimeout(fallback);
      this.panel.removeEventListener('animationend', finish);
      hide();
    };
    this.panel.addEventListener('animationend', finish);
    const fallback = setTimeout(finish, 400);
  }

  /** On phones the panel covers the page, so it behaves as a modal dialog. */
  private isFullScreen(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(max-width: 480px)').matches;
  }

  /** Keeps Tab / Shift+Tab cycling inside the panel. */
  private trapFocus(event: KeyboardEvent): void {
    const focusable = [
      ...this.panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]',
      ),
    ];
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    const active = this.shadow.activeElement;
    if (event.shiftKey && (active === first || !this.panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private bubble(role: ChatMessage['role'], content: string, extraClass = ''): HTMLElement {
    const node = el('div', { class: `message ${role} ${extraClass}`.trim() });
    const label = el('span', { class: 'sr-only' });
    label.textContent = `${role === 'user' ? this.strings.you : this.strings.assistant}: `;
    if (role === 'user') {
      // Visitor text is never parsed as Markdown/HTML.
      node.append(label, document.createTextNode(content));
    } else {
      node.innerHTML = renderMarkdown(content); // escaped + whitelisted, see markdown.ts
      node.prepend(label);
    }
    return node;
  }

  private updateStreamingBubble(): void {
    const current = this.messages.querySelector<HTMLElement>('.streaming, .typing');
    const fresh = this.bubble('assistant', this.streaming?.text ?? '', 'streaming');
    const wasNearBottom = this.isNearBottom();
    if (current) current.replaceWith(fresh);
    else this.messages.append(fresh);
    if (wasNearBottom) this.scrollToBottom();
  }

  private errorBlock(error: ErrorState): HTMLElement {
    const block = el('div', { class: 'error', role: 'alert' });
    const text = el('p');
    text.textContent = this.errorMessage(error);
    const retry = el('button', { class: 'retry', type: 'button' });
    retry.textContent = this.strings.retry;
    retry.addEventListener('click', () => this.retry());
    block.append(text, retry);
    return block;
  }

  private errorMessage(error: ErrorState): string {
    const messages = this.strings.errors;
    switch (error.kind) {
      case 'rate_limited':
        return format(messages.rateLimited, {
          minutes: Math.max(1, Math.ceil((error.retryAfter ?? 60) / 60)),
        });
      case 'offline':
        return messages.offline;
      case 'network':
        return messages.network;
      case 'unavailable':
        return messages.unavailable;
      case 'config':
        return messages.config;
      default:
        return messages.generic;
    }
  }

  private updateComposer(): void {
    const remaining = MAX_USER_MESSAGE_CHARS - this.input.value.length;
    const showCounter = remaining <= COUNTER_THRESHOLD;
    this.counter.textContent = showCounter
      ? format(this.strings.charsLeft, { count: remaining })
      : '';
    this.counter.classList.toggle('warn', remaining <= 20);
    this.sendButton.disabled =
      !!this.streaming || this.input.value.trim() === '' || this.error?.kind === 'config';

    // Grow the textarea with its content, up to the CSS max-height.
    this.input.style.height = 'auto';
    this.input.style.height = `${Math.min(this.input.scrollHeight, 120)}px`;
  }

  private announce(text: string): void {
    // Clearing first makes screen readers re-announce identical messages.
    this.announcer.textContent = '';
    requestAnimationFrame(() => {
      this.announcer.textContent = text;
    });
  }

  private isNearBottom(): boolean {
    const { scrollTop, scrollHeight, clientHeight } = this.messages;
    return scrollHeight - scrollTop - clientHeight < 80;
  }

  private scrollToBottom(): void {
    this.messages.scrollTop = this.messages.scrollHeight;
  }
}
