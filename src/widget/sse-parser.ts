import type { ChatStreamEvent } from '../shared/protocol.js';

/**
 * Incremental parser for the API's SSE stream. Network chunks can split a
 * frame anywhere (even inside a multi-byte character, which TextDecoder's
 * `stream` mode handles), so incomplete frames are buffered until "\n\n".
 */
export function createSseParser(onEvent: (event: ChatStreamEvent) => void) {
  const decoder = new TextDecoder();
  let buffer = '';

  function flushFrames(): void {
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = frame
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) {
        try {
          onEvent(JSON.parse(data) as ChatStreamEvent);
        } catch {
          // Ignore malformed frames rather than breaking the whole answer.
        }
      }
      boundary = buffer.indexOf('\n\n');
    }
  }

  return {
    push(chunk: Uint8Array): void {
      buffer += decoder.decode(chunk, { stream: true }).replace(/\r\n/g, '\n');
      flushFrames();
    },
    end(): void {
      buffer += decoder.decode();
      if (buffer.trim()) {
        buffer += '\n\n';
        flushFrames();
      }
    },
  };
}
