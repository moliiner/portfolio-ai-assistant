import type { UiStrings } from './types.js';

export const en: UiStrings = {
  openChat: 'Ask the AI about {name}',
  openChatGeneric: 'Ask the AI',
  closeChat: 'Close chat',
  title: 'Ask about {name}',
  greeting:
    "Hi, I'm {name}'s AI assistant. Ask me about experience, projects or skills. I only use what's published on this site.",
  suggestionsLabel: 'Suggested questions',
  inputLabel: 'Your question',
  inputPlaceholder: 'Type your question…',
  send: 'Send',
  newConversation: 'Start a new conversation',
  contact: 'Contact {name}',
  typing: 'The assistant is typing…',
  disclaimer: 'AI-generated answers. They may contain mistakes.',
  charsLeft: '{count} characters left',
  retry: 'Retry',
  truncated: 'The answer was shortened. Ask for more detail if you need it.',
  you: 'You',
  assistant: 'Assistant',
  errors: {
    offline: 'You seem to be offline. Check your connection and try again.',
    network: "Couldn't reach the assistant. Please try again.",
    rateLimited: "You've sent a lot of messages. Please try again in {minutes} min.",
    unavailable: 'The assistant is temporarily unavailable. Please try again in a moment.',
    generic: 'Something went wrong. Please try again.',
    config: "The assistant couldn't load. Please try again later.",
  },
};
