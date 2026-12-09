import type { APIRoute } from 'astro';
import { setWishStatusApi } from '../../../../server/http';
import { respond } from '../../../../server/respond';

export const POST: APIRoute = async ({ request, cookies, params }) => {
  return respond(cookies, await setWishStatusApi(request, params.id ?? ''));
};
