import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { listChats } from '#lib/server/messaging/chats.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  return { chats: listChats(event.locals.context.database, user.id) };
});
