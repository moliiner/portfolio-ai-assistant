/**
 * Widget CSS, injected into the Shadow DOM so host-page styles cannot leak in
 * and ours cannot leak out. `:host { all: initial }` also resets inherited
 * properties (font, colour, line-height…) coming from the page.
 *
 * Colours are CSS custom properties set from JS (see ui.ts) so the brand
 * colour and the light/dark theme can change at runtime.
 *
 * No font is downloaded: Pretendard is used when the page already loads it,
 * otherwise the system's own font for each script.
 */
export const STYLES = /* css */ `
:host {
  all: initial;
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 2147483000;
}
.root {
  color: var(--paa-text);
  font-family: "Pretendard Variable", Pretendard, system-ui, -apple-system, "Segoe UI", Roboto, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif;
  font-size: 16px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
/* Korean wraps between words, never inside them. */
.root:lang(ko) { line-height: 1.65; word-break: keep-all; }
/* Japanese fonts first: Korean ones draw many kanji with different shapes. */
.root:lang(ja) {
  font-family: "Pretendard JP Variable", "Pretendard JP", "Hiragino Sans", "Yu Gothic UI", Meiryo, "Noto Sans JP", system-ui, sans-serif;
  line-height: 1.7; line-break: strict; word-break: auto-phrase;
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button, textarea { font: inherit; color: inherit; }

.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

:focus-visible { outline: 3px solid var(--paa-focus); outline-offset: 2px; }

.mark { display: block; flex: none; color: var(--paa-on-primary); }
.mark .bubble { fill: var(--paa-primary); }
.mark .cheek { opacity: 0.5; }
.mark .eye { transform-box: fill-box; transform-origin: center; }

.launcher {
  display: flex; align-items: center; gap: 8px;
  padding: 0; border: none; border-radius: 16px; background: none; cursor: pointer;
}
.launcher .mark {
  width: 64px; height: 64px; overflow: visible;
  filter: drop-shadow(0 4px 10px rgb(15 43 75 / 0.35));
  transition: transform 0.18s ease;
}
/* The white edge keeps the shape visible on dark and on same-coloured pages. */
.launcher .bubble { stroke: #ffffff; stroke-width: 2; }
.launcher:hover .mark { transform: translateY(-2px); }
.launcher:hover .eye { animation: paa-blink 0.32s ease; }
:host([data-open]) .launcher .mark { transform: scale(0.88); }
.launcher-label {
  padding: 8px 12px; border: 1px solid var(--paa-border); border-radius: 8px;
  background: var(--paa-bg); font-size: 15px; font-weight: 600; line-height: 1.4; white-space: nowrap;
  box-shadow: 0 4px 12px rgb(15 43 75 / 0.18);
}
:host([data-seen]) .launcher-label { display: none; }
@keyframes paa-blink { 50% { transform: scaleY(0.12); } }

.panel {
  position: absolute; right: 0; bottom: 76px;
  width: min(400px, calc(100vw - 40px));
  height: min(640px, calc(100vh - 116px));
  display: flex; flex-direction: column;
  background: var(--paa-bg); color: var(--paa-text);
  border: 1px solid var(--paa-border); border-radius: 16px;
  box-shadow: 0 2px 6px rgb(15 43 75 / 0.12), 0 24px 48px -12px rgb(15 43 75 / 0.4);
  overflow: hidden;
  transform-origin: bottom right;
  animation: paa-panel-in 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.panel.closing { animation: paa-panel-out 0.14s ease-in forwards; }

@keyframes paa-panel-in {
  from { opacity: 0; transform: translateY(12px) scale(0.94); }
}
@keyframes paa-panel-out {
  to { opacity: 0; transform: translateY(12px) scale(0.94); }
}

.header {
  display: flex; align-items: center;
  padding: 8px 8px 8px 16px; border-bottom: 1px solid var(--paa-border);
}
.header .mark { width: 36px; height: 36px; margin-right: 8px; }
.header h2 { flex: 1; margin: 0; font-size: 16px; font-weight: 700; line-height: 1.35; text-wrap: balance; }
.icon-button {
  width: 44px; height: 44px; flex: none; border: none; border-radius: 8px; cursor: pointer;
  display: grid; place-items: center; background: transparent; color: var(--paa-muted);
}
.icon-button:hover { background: var(--paa-surface); color: var(--paa-text); }
.icon-button svg { width: 20px; height: 20px; }
.icon-button:focus-visible, .messages:focus-visible { outline-offset: -3px; }

.messages {
  position: relative; flex: 1; overflow-y: auto; padding: 16px;
  display: flex; flex-direction: column; gap: 12px;
  overscroll-behavior: contain;
  scrollbar-width: thin; scrollbar-color: var(--paa-control) transparent;
}

.message { flex: none; max-width: 90%; padding: 10px 14px; border-radius: 12px; overflow-wrap: anywhere; }
.message p { margin: 0; }
.message p + p, .message p + ul, .message p + ol, .message ul + p, .message ol + p { margin-top: 8px; }
.message ul, .message ol { margin: 0; padding-left: 20px; }
.message li + li { margin-top: 4px; }
.message a { color: inherit; text-decoration: underline; text-underline-offset: 0.2em; }
.message.assistant {
  align-self: flex-start; background: var(--paa-surface); border-bottom-left-radius: 4px;
}
.message.user {
  align-self: flex-end; background: var(--paa-primary); color: var(--paa-on-primary);
  border-bottom-right-radius: 4px; white-space: pre-wrap;
}

.suggestions { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.suggestion {
  width: 100%; min-height: 44px; padding: 8px 14px; border-radius: 8px;
  text-align: left; line-height: 1.45; cursor: pointer;
  background: var(--paa-bg); border: 1px solid var(--paa-control); color: var(--paa-text);
}
.suggestion:hover { background: var(--paa-surface); border-color: var(--paa-accent); }
.suggestion:active { transform: scale(0.99); }
.contact {
  align-self: flex-start; display: inline-flex; align-items: center; min-height: 44px;
  color: var(--paa-accent); font-weight: 600; text-underline-offset: 0.2em;
}
.contact:hover { text-decoration-thickness: 2px; }

/* The five bars of the assistant's face, moving like a sound level while it thinks. */
.typing { display: inline-flex; align-items: flex-end; gap: 3px; height: 46px; padding: 14px; }
.typing span {
  width: 5px; height: 9px; border-radius: 2px; background: var(--paa-accent);
  transform-origin: bottom;
  animation: paa-level 0.9s infinite ease-in-out alternate;
}
.typing span:nth-child(even) { height: 18px; animation-delay: -0.45s; }
.typing span:nth-child(3) { height: 7px; animation-delay: -0.2s; }
.typing span:last-child { animation-delay: -0.7s; }
@keyframes paa-level { from { transform: scaleY(0.35); } to { transform: scaleY(1); } }

.notice { font-size: 14px; color: var(--paa-muted); margin: 0; }

.error {
  align-self: stretch; display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 12px; border-radius: 8px;
  background: var(--paa-error-bg); color: var(--paa-error-text); border: 1px solid var(--paa-error-border);
}
.error p { margin: 0; flex: 1 1 180px; }
.retry {
  cursor: pointer; min-height: 44px; padding: 8px 16px; border-radius: 8px; font-weight: 600;
  background: var(--paa-bg); color: var(--paa-text); border: 1px solid var(--paa-control);
}

.composer {
  display: flex; align-items: flex-end; gap: 8px;
  padding: 12px 12px 4px; border-top: 1px solid var(--paa-border);
}
/* 16px or more: below that, iOS Safari zooms the page when the field gets focus. */
.composer textarea {
  flex: 1; min-width: 0; resize: none; min-height: 44px; max-height: 120px; padding: 9px 12px;
  border: 1px solid var(--paa-control); border-radius: 8px;
  background: var(--paa-bg); color: var(--paa-text); line-height: 1.5;
}
.composer textarea::placeholder { color: var(--paa-muted); opacity: 1; }
.composer textarea:focus-visible { outline-offset: -1px; }
.send {
  width: 44px; height: 44px; flex: none; border: none; border-radius: 8px; cursor: pointer;
  display: grid; place-items: center;
  background: var(--paa-primary); color: var(--paa-on-primary);
}
.send:disabled { background: var(--paa-surface); color: var(--paa-muted); cursor: not-allowed; }
.send svg { width: 20px; height: 20px; }

.footer {
  display: flex; justify-content: space-between; gap: 8px;
  padding: 0 14px max(10px, env(safe-area-inset-bottom)); font-size: 13px; color: var(--paa-muted);
}
.footer p { margin: 0; }
.counter { white-space: nowrap; }
.counter.warn { color: var(--paa-error-text); font-weight: 600; }

/* Phones: the panel takes the whole screen. */
@media (max-width: 480px) {
  .launcher-label { display: none; }
  .launcher .mark { width: 60px; height: 60px; }
  .panel {
    position: fixed; inset: 0; width: 100vw; height: 100vh; height: 100dvh;
    border: none; border-radius: 0;
    transform-origin: bottom center;
  }
  :host([data-open]) .launcher { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  *, .panel.closing, .launcher:hover .eye { transition: none; animation: none; }
  .panel, .typing span { animation: none; }
}
`;
