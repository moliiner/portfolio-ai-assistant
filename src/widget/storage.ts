import {
  MAX_ASSISTANT_MESSAGE_CHARS,
  MAX_INCOMING_MESSAGES,
  type ChatMessage,
} from '../shared/protocol.js';

/**
 * Conversation history in sessionStorage: survives page navigation within the
 * portfolio, disappears when the tab closes. Storage can be unavailable
 * (privacy modes, sandboxed iframes, quota), so every access is guarded and
 * failures simply mean "no history".
 */
export interface HistoryStore {
  load(): ChatMessage[];
  save(messages: ChatMessage[]): void;
  clear(): void;
}

export function getSessionStorage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined; // Accessing the property itself can throw (e.g. blocked cookies).
  }
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== 'object' || value === null) return false;
  const { role, content } = value as Record<string, unknown>;
  return (
    (role === 'user' || role === 'assistant') &&
    typeof content === 'string' &&
    content.length > 0 &&
    content.length <= MAX_ASSISTANT_MESSAGE_CHARS
  );
}

export function createHistoryStore(storage: Storage | undefined, siteId: string): HistoryStore {
  const key = `portfolio-ai-assistant:${siteId}:history`;

  return {
    load() {
      try {
        const parsed: unknown = JSON.parse(storage?.getItem(key) ?? '[]');
        return Array.isArray(parsed) ? parsed.filter(isChatMessage) : [];
      } catch {
        return [];
      }
    },
    save(messages) {
      try {
        storage?.setItem(key, JSON.stringify(messages.slice(-MAX_INCOMING_MESSAGES)));
      } catch {
        // Quota exceeded or storage disabled: keep working without persistence.
      }
    },
    clear() {
      try {
        storage?.removeItem(key);
      } catch {
        // Nothing to clear.
      }
    },
  };
}
