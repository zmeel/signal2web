import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { messageCompletion } from '#lib/server/http/schemas.ts';
import { completeMessages } from '#lib/server/messaging/complete-messages.ts';
import type { RequestHandler } from './$types';

/** Adds what was missing from messages that are stored already. */
export const POST: RequestHandler = endpoint(messageCompletion, (event, { address, messages }) => {
  const { user } = requireSession(event);
  const target = { userId: user.id, chatId: event.params.id, address };
  return { completed: completeMessages(event.locals.context, target, messages) };
});
