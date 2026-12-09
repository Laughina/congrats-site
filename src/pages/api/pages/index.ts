import type { APIRoute } from 'astro';
import { createPageApi, listPagesApi } from '../../../server/http';
import { respond } from '../../../server/respond';

export const GET: APIRoute = async ({ request, cookies }) => {
  return respond(cookies, await listPagesApi(request));
};

export const POST: APIRoute = async ({ request, cookies }) => {
  return respond(cookies, await createPageApi(request));
};
