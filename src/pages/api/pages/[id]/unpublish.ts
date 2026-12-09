import type { APIRoute } from 'astro';
import { unpublishPageApi } from '../../../../server/http';
import { respond } from '../../../../server/respond';

export const POST: APIRoute = async ({ request, cookies, params }) => {
  return respond(cookies, await unpublishPageApi(request, params.id ?? ''));
};
