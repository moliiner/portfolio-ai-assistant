import { getApp } from '../src/server/app.js';

/**
 * Vercel Function (Node.js runtime, Web-standard Request/Response).
 * GET /api/site?siteId=… returns the public widget settings for a site.
 */
export function GET(request: Request): Response {
  return getApp().site(request);
}

export function OPTIONS(request: Request): Response {
  return getApp().site(request);
}
