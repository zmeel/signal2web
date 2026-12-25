import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { linkingConfirmation } from '#lib/server/http/schemas.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(linkingConfirmation, async (event, { code }) => {
  const { user } = requireSession(event);
  if (!event.locals.linking) throw new RequestError('not_found');
  await event.locals.linking.confirm(user.id, code);
});
