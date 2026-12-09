import type { APIRoute } from 'astro';
import { destroySession } from '../../../server/auth';

export const POST: APIRoute = async ({ cookies, redirect }) => {
  await destroySession(cookies.get('session')?.value);
  cookies.delete('session', { path: '/' });
  return redirect('/', 303);
};
