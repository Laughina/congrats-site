import type { APIRoute } from 'astro';
import { listWishesApi } from '../../../../server/http';
import { respond } from '../../../../server/respond';

export const GET: APIRoute = async ({ request, cookies, params }) => {
  return respond(cookies, await listWishesApi(request, params.id ?? ''));
};
