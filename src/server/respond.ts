import { SESSION_MAX_AGE } from './auth';
import type { ApiResult } from './http';

type CookieJar = {
  set: (name: string, value: string, options?: Record<string, unknown>) => void;
  delete: (name: string, options?: { path?: string }) => void;
};

export function respond(cookies: CookieJar, result: ApiResult): Response {
  if (result.sessionId) {
    cookies.set('session', result.sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    });
  }
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
