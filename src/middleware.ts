import { defineMiddleware } from 'astro:middleware';
import { getUserBySession } from './server/auth';

export const onRequest = defineMiddleware(async (context, next) => {
  const sessionId = context.cookies.get('session')?.value;
  context.locals.user = await getUserBySession(sessionId);
  const response = await next();
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'same-origin');
  return response;
});
