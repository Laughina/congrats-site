import type { APIRoute } from 'astro';
import { getPageApi, updatePageApi } from '../../../server/http';
import { respond } from '../../../server/respond';

export const GET: APIRoute = async ({ request, cookies, params }) => {
  return respond(cookies, await getPageApi(request, params.id ?? ''));
};

export const PUT: APIRoute = async ({ request, cookies, params }) => {
  return respond(cookies, await updatePageApi(request, params.id ?? ''));
};
