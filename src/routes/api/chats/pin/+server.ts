import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { pinning } from '#lib/server/http/schemas.ts';
import { pinChats } from '#lib/server/messaging/pin.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(pinning, (event, { ids, isPinned }) => {
  const { user } = requireSession(event);
  pinChats(event.locals.context, user.id, ids, isPinned);
});
