import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { outgoingReaction } from '#lib/server/http/schemas.ts';
import { sendReaction } from '#lib/server/messaging/react.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(outgoingReaction, (event, reaction) => {
  const { user } = requireSession(event);
  return sendReaction(event.locals.context, user.id, event.params.id, reaction);
});
