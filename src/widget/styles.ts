/**
 * Widget CSS, injected into the Shadow DOM so host-page styles cannot leak in
 * and ours cannot leak out. `:host { all: initial }` also resets inherited
 * properties (font, colour, line-height…) coming from the page.
 *
 * Colours are CSS custom properties set from JS (see ui.ts) so the brand
 * colour and the light/dark theme can change at runtime.
 */
export const STYLES = /* css */ `
:host {
  all: initial;
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 2147483000;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif;
  font-size: 15px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.root { color: var(--paa-text); }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button, textarea { font: inherit; color: inherit; }

.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

:focus-visible { outline: 2px solid var(--paa-focus); outline-offset: 2px; }

.launcher {
  width: 60px; height: 60px; padding: 0; border: none; cursor: pointer;
  border-radius: 22%; /* matches the icon's rounded corners */
  display: block; background: transparent;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.25);
  transition: transform 0.15s ease;
}
.launcher:hover { transform: scale(1.05); }
:host([data-open]) .launcher { transform: scale(0.9); }
.launcher svg { display: block; width: 100%; height: 100%; }

.panel {
  position: absolute; right: 0; bottom: 76px;
  width: min(380px, calc(100vw - 40px));
  height: min(600px, calc(100vh - 120px));
  display: flex; flex-direction: column;
  background: var(--paa-bg); color: var(--paa-text);
  border: 1px solid var(--paa-border); border-radius: 16px;
  box-shadow: 0 12px 40px rgb(0 0 0 / 0.25);
  overflow: hidden;
  transform-origin: bottom right;
  animation: paa-panel-in 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
.panel.closing { animation: paa-panel-out 0.16s ease-in forwards; }

@keyframes paa-panel-in {
  from { opacity: 0; transform: translateY(12px) scale(0.92); }
}
@keyframes paa-panel-out {
  to { opacity: 0; transform: translateY(12px) scale(0.92); }
}

.header {
  display: flex; align-items: center; gap: 4px;
  padding: 12px 8px 12px 16px;
  background: var(--paa-primary); color: var(--paa-on-primary);
}
.header h2 { flex: 1; margin: 0; font-size: 16px; font-weight: 600; line-height: 1.3; }
.icon-button {
  width: 36px; height: 36px; border: none; border-radius: 8px; cursor: pointer;
  display: grid; place-items: center; background: transparent; color: inherit;
}
.icon-button:hover { background: rgb(127 127 127 / 0.2); }
.icon-button svg { width: 20px; height: 20px; }
.header :focus-visible { outline-color: var(--paa-on-primary); outline-offset: -2px; }

.messages {
  flex: 1; overflow-y: auto; padding: 16px;
  display: flex; flex-direction: column; gap: 12px;
  overscroll-behavior: contain;
}

.message { max-width: 88%; padding: 10px 14px; border-radius: 14px; overflow-wrap: anywhere; }
.message p { margin: 0; }
.message p + p, .message p + ul, .message p + ol, .message ul + p, .message ol + p { margin-top: 8px; }
.message ul, .message ol { margin: 0; padding-left: 20px; }
.message li + li { margin-top: 2px; }
.message a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.message.assistant {
  align-self: flex-start; background: var(--paa-surface); border-bottom-left-radius: 4px;
}
.message.user {
  align-self: flex-end; background: var(--paa-primary); color: var(--paa-on-primary);
  border-bottom-right-radius: 4px; white-space: pre-wrap;
}

.suggestions { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.suggestion {
  text-align: left; cursor: pointer; padding: 8px 12px; border-radius: 999px;
  background: var(--paa-bg); border: 1px solid var(--paa-accent); color: var(--paa-text);
}
.suggestion:hover { background: var(--paa-surface); }

.typing { display: inline-flex; gap: 4px; padding: 14px; }
.typing span {
  width: 7px; height: 7px; border-radius: 50%; background: var(--paa-muted);
  animation: paa-bounce 1.2s infinite ease-in-out;
}
.typing span:nth-child(2) { animation-delay: 0.15s; }
.typing span:nth-child(3) { animation-delay: 0.3s; }
@keyframes paa-bounce { 0%, 60%, 100% { opacity: 0.35; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-3px); } }

.notice { font-size: 13px; color: var(--paa-muted); margin: 0; }

.error {
  align-self: stretch; display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 10px 12px; border-radius: 10px;
  background: var(--paa-error-bg); color: var(--paa-error-text); border: 1px solid var(--paa-error-border);
}
.error p { margin: 0; flex: 1 1 180px; }
.retry {
  cursor: pointer; padding: 6px 12px; border-radius: 8px; font-weight: 600;
  background: var(--paa-bg); color: var(--paa-text); border: 1px solid var(--paa-border);
}

.composer {
  display: flex; align-items: flex-end; gap: 8px;
  padding: 10px 12px 4px; border-top: 1px solid var(--paa-border);
}
.composer textarea {
  flex: 1; resize: none; min-height: 42px; max-height: 120px; padding: 10px 12px;
  border: 1px solid var(--paa-border); border-radius: 12px;
  background: var(--paa-bg); color: var(--paa-text); line-height: 1.4;
}
.composer textarea::placeholder { color: var(--paa-muted); opacity: 1; }
.composer textarea:focus-visible { outline-offset: 0; }
.send {
  width: 42px; height: 42px; flex: none; border: none; border-radius: 12px; cursor: pointer;
  display: grid; place-items: center;
  background: var(--paa-primary); color: var(--paa-on-primary);
}
.send:disabled { opacity: 0.5; cursor: not-allowed; }
.send svg { width: 20px; height: 20px; }

.footer { display: flex; justify-content: space-between; gap: 8px; padding: 2px 14px 10px; font-size: 12px; color: var(--paa-muted); }
.footer p { margin: 0; }
.counter.warn { color: var(--paa-error-text); font-weight: 600; }

/* Phones: the panel takes the whole screen. */
@media (max-width: 480px) {
  .panel {
    position: fixed; inset: 0; width: 100vw; height: 100vh; height: 100dvh;
    border: none; border-radius: 0;
    transform-origin: bottom center;
  }
  :host([data-open]) .launcher { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .launcher, .panel, .panel.closing, .typing span { transition: none; animation: none; }
}
`;
