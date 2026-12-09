import type { APIRoute } from 'astro';
import { createWishApi, publicWishesApi } from '../../../../server/http';
import { respond } from '../../../../server/respond';

export const GET: APIRoute = async ({ cookies, params }) => {
  return respond(cookies, await publicWishesApi(params.slug ?? ''));
};

export const POST: APIRoute = async ({ request, cookies, params }) => {
  return respond(cookies, await createWishApi(request, params.slug ?? ''));
};
