import { getApp } from '../src/server/app.js';

/**
 * Vercel Function (Node.js runtime, Web-standard Request/Response).
 * POST /api/chat streams the assistant's answer as server-sent events.
 */
export function POST(request: Request): Promise<Response> {
  return getApp().chat(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return getApp().chat(request);
}
