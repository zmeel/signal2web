import { endpoint, endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { chatAddress } from '#lib/server/http/schemas.ts';
import { listChats } from '#lib/server/messaging/chats.ts';
import { startChat } from '#lib/server/messaging/start-chat.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  return { chats: listChats(event.locals.context.database, user.id) };
});

/** Starts a chat with a contact, or finds the one that exists. */
export const POST: RequestHandler = endpoint(chatAddress, async (event, { address }) => {
  const { user } = requireSession(event);
  return { chatId: await startChat(event.locals.context, user.id, address) };
});
