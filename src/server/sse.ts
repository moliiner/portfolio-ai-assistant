import type { ChatStreamEvent } from '../shared/chat-protocol.js';

export const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  // Disables response buffering in nginx-style proxies so tokens arrive immediately.
  'X-Accel-Buffering': 'no',
} as const;

const encoder = new TextEncoder();

/** Encodes one event as an SSE frame: `data: {json}\n\n`. JSON never contains raw newlines. */
export function encodeSseEvent(event: ChatStreamEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}
