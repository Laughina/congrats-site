import type { APIRoute } from 'astro';
import { destroySession } from '../../../server/auth';

export const POST: APIRoute = async ({ cookies }) => {
  await destroySession(cookies.get('session')?.value);
  cookies.delete('session', { path: '/' });
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
};
