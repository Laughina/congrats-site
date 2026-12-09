import type { APIRoute } from 'astro';
import { coverResponse } from '../../../server/covers';

export const GET: APIRoute = ({ params }) => {
  return coverResponse(params.file ?? '');
};
