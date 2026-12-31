/**
 * chatbot.js entry point.
 *
 *   <script src="https://<deploy>/chatbot.js" data-site-id="my-site"
 *           data-lang="auto" data-theme="auto" defer></script>
 *
 * Attributes:
 *   data-site-id  (required) key in the server's sites.config.ts
 *   data-lang     "auto" (default) | "en" | "es" | "ko" | "ja"
 *   data-theme    "auto" (default) | "light" | "dark"
 *   data-api      optional API origin; defaults to the origin chatbot.js is served from
 *
 * Exposes `window.PortfolioAssistant` with open/close/toggle/ask/setLanguage/setTheme.
 */
import { isSupportedLanguage, type Language } from '../shared/languages.js';
import { resolveLanguage } from './lang.js';
import { getSessionStorage } from './storage.js';
import { ChatWidget, type Theme } from './ui.js';

export interface PortfolioAssistantApi {
  open(): void;
  close(): void;
  toggle(): void;
  ask(question: string): void;
  setLanguage(lang: Language): void;
  setTheme(theme: Theme): void;
}

declare global {
  interface Window {
    PortfolioAssistant?: PortfolioAssistantApi;
  }
}

// Must be read synchronously: `currentScript` is null once the script has run.
const script =
  (document.currentScript as HTMLScriptElement | null) ??
  document.querySelector<HTMLScriptElement>('script[data-site-id]');

function parseTheme(value: string | undefined): Theme {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

function init(): void {
  if (window.PortfolioAssistant) return; // the snippet was included twice
  const siteId = script?.dataset.siteId?.trim();
  if (!script || !siteId) {
    console.error('[portfolio-ai-assistant] Missing data-site-id on the <script> tag.');
    return;
  }

  const apiBase = (script.dataset.api ?? new URL(script.src, location.href).origin).replace(
    /\/$/,
    '',
  );
  const lang = resolveLanguage({
    dataLang: script.dataset.lang,
    htmlLang: document.documentElement.lang,
    browserLanguages: navigator.languages?.length ? navigator.languages : [navigator.language],
  });

  const widget = new ChatWidget(
    { siteId, apiBase, lang, theme: parseTheme(script.dataset.theme) },
    { storage: getSessionStorage() },
  );
  widget.mount();

  window.PortfolioAssistant = {
    open: () => widget.open(),
    close: () => widget.close(),
    toggle: () => widget.toggle(),
    ask: (question) => widget.ask(String(question)),
    setLanguage: (next) => {
      if (isSupportedLanguage(next)) widget.setLanguage(next);
    },
    setTheme: (next) => widget.setTheme(parseTheme(next)),
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
