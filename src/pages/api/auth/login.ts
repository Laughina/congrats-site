import type { APIRoute } from 'astro';
import { loginApi } from '../../../server/http';
import { respond } from '../../../server/respond';

export const POST: APIRoute = async ({ request, cookies }) => {
  return respond(cookies, await loginApi(request));
};
