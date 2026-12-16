import { defineMiddleware } from 'astro:middleware';
import { getOrganizer } from './server/auth';

export const onRequest = defineMiddleware(async (context, next) => {
  const sessionId = context.cookies.get('session')?.value;
  context.locals.user = await getOrganizer(sessionId, context.cookies.get('guest_session')?.value);
  const response = await next();
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'same-origin');
  const path = context.url.pathname;
  // Хешированные сборки, шрифты и уже уменьшенные обложки можно держать в кэше долго.
  if (
    path.startsWith('/_astro/') ||
    path.startsWith('/media/covers/') ||
    path.includes('/@fontsource/') ||
    path.endsWith('.woff2')
  ) {
    response.headers.set('cache-control', 'public, max-age=31536000, immutable');
  } else {
    response.headers.set('cache-control', 'private, no-store');
  }
  return response;
});
