import type { APIRoute } from 'astro';
import { publicPageApi } from '../../../server/http';
import { respond } from '../../../server/respond';

export const GET: APIRoute = async ({ cookies, params }) => {
  return respond(cookies, await publicPageApi(params.slug ?? ''));
};
