import type { APIRoute } from 'astro';
import { registerApi } from '../../../server/http';
import { respond } from '../../../server/respond';

export const POST: APIRoute = async ({ request, cookies }) => {
  return respond(cookies, await registerApi(request));
};
