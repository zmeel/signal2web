import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { deletion } from '#lib/server/http/schemas.ts';
import { deleteMessages } from '#lib/server/messaging/removal.ts';
import type { RequestHandler } from './$types';

/** Deletes here only: Signal, and everyone else, keeps their own copy. */
export const POST: RequestHandler = endpoint(deletion, (event, { ids }) => {
  const { user } = requireSession(event);
  return deleteMessages(event.locals.context, user.id, ids);
});
