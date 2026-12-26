import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { storedSelection } from '#lib/server/http/schemas.ts';
import { readStored } from '#lib/server/messaging/complete-messages.ts';
import type { RequestHandler } from './$types';

/** Gives messages back to the browser, which can see whether a file is missing. */
export const POST: RequestHandler = endpoint(storedSelection, (event, { address, ids }) => {
  const { user } = requireSession(event);
  const target = { userId: user.id, chatId: event.params.id, address };
  return { messages: readStored(event.locals.context, target, ids) };
});
