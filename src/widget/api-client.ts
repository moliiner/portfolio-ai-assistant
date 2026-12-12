import type {
  ChatErrorBody,
  ChatErrorCode,
  ChatRequestBody,
  PublicSiteConfig,
} from '../shared/protocol.js';
import { createSseParser } from './sse-parser.js';

/** What went wrong, from the visitor's point of view (each maps to a UI message). */
export type ClientErrorKind =
  'offline' | 'network' | 'rate_limited' | 'unavailable' | 'generic' | 'config';

export class ChatClientError extends Error {
  override name = 'ChatClientError';
  constructor(
    readonly kind: ClientErrorKind,
    /** Seconds until retry is allowed (rate limiting only). */
    readonly retryAfter?: number,
  ) {
    super(kind);
  }
}

export function errorKindForCode(code: ChatErrorCode | undefined): ClientErrorKind {
  switch (code) {
    case 'rate_limited':
      return 'rate_limited';
    case 'unavailable':
    case 'internal':
      return 'unavailable';
    case 'unknown_site':
    case 'forbidden_origin':
      return 'config';
    default:
      return 'generic';
  }
}

function networkError(): ChatClientError {
  return new ChatClientError(navigator.onLine === false ? 'offline' : 'network');
}

async function errorFromResponse(response: Response): Promise<ChatClientError> {
  let body: Partial<ChatErrorBody> = {};
  try {
    body = (await response.json()) as Partial<ChatErrorBody>;
  } catch {
    // Non-JSON error (e.g. a proxy page): fall back to the status code.
  }
  const code = body.error ?? (response.status === 429 ? 'rate_limited' : undefined);
  const retryAfter = body.retryAfter ?? (Number(response.headers.get('retry-after')) || undefined);
  return new ChatClientError(errorKindForCode(code), retryAfter);
}

export async function fetchSiteConfig(
  apiBase: string,
  siteId: string,
  fetchFn: typeof fetch = fetch,
): Promise<PublicSiteConfig> {
  let response: Response;
  try {
    response = await fetchFn(`${apiBase}/api/site?siteId=${encodeURIComponent(siteId)}`);
  } catch {
    throw networkError();
  }
  if (!response.ok) throw new ChatClientError('config');
  return (await response.json()) as PublicSiteConfig;
}

export interface StreamChatOptions {
  apiBase: string;
  body: ChatRequestBody;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}

/** Sends the conversation and calls `onDelta` for every streamed chunk. Resolves when done. */
export async function streamChat(options: StreamChatOptions): Promise<{ truncated: boolean }> {
  const { apiBase, body, onDelta, signal, fetchFn = fetch } = options;

  let response: Response;
  try {
    response = await fetchFn(`${apiBase}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw networkError();
  }
  if (!response.ok || !response.body) throw await errorFromResponse(response);

  let outcome: { truncated: boolean } | ChatClientError | undefined;
  const parser = createSseParser((event) => {
    if (event.type === 'delta') onDelta(event.text);
    else if (event.type === 'done') outcome = { truncated: event.truncated };
    else outcome = new ChatClientError(errorKindForCode(event.code));
  });

  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(value);
      if (outcome) break;
    }
    parser.end();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw networkError();
  } finally {
    // Closes the connection if we stopped early; a no-op if the stream already ended.
    reader.cancel().catch(() => undefined);
  }

  if (outcome instanceof ChatClientError) throw outcome;
  // The connection closed without a final event: the answer is incomplete.
  if (!outcome) throw networkError();
  return outcome;
}
