import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { remoteDeletion } from '#lib/server/http/schemas.ts';
import { deleteForEveryone } from '#lib/server/messaging/remote-deletion.ts';
import type { RequestHandler } from './$types';

/** Deletes a message of the user for everyone in the chat. */
export const POST: RequestHandler = endpoint(remoteDeletion, (event, target) => {
  const { user } = requireSession(event);
  return deleteForEveryone(event.locals.context, user.id, event.params.id, target);
});
