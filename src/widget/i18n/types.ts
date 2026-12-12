/**
 * UI strings. `{name}`, `{count}` and `{minutes}` are placeholders filled by `format()`.
 * Every language must provide every key — the type checker enforces it.
 */
export interface UiStrings {
  openChat: string;
  /** Launcher label before the owner's name is known. */
  openChatGeneric: string;
  closeChat: string;
  title: string;
  greeting: string;
  suggestionsLabel: string;
  inputLabel: string;
  inputPlaceholder: string;
  send: string;
  newConversation: string;
  typing: string;
  disclaimer: string;
  charsLeft: string;
  retry: string;
  truncated: string;
  you: string;
  assistant: string;
  errors: {
    offline: string;
    network: string;
    rateLimited: string;
    unavailable: string;
    generic: string;
    config: string;
  };
}
