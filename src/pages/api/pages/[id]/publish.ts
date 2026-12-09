import type { APIRoute } from 'astro';
import { publishPageApi } from '../../../../server/http';
import { respond } from '../../../../server/respond';

export const POST: APIRoute = async ({ request, cookies, params }) => {
  return respond(cookies, await publishPageApi(request, params.id ?? ''));
};
