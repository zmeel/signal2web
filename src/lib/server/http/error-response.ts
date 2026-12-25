import type { RequestError } from '../request-error.ts';

export function errorResponse(error: RequestError): Response {
  return Response.json({ code: error.code }, { status: error.status });
}
