import { endpointWithoutInput } from '#lib/server/http/endpoint.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpointWithoutInput(({ locals }) =>
  locals.context.webAuthn.authenticationOptions()
);
