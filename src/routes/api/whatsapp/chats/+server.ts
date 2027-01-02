import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { listWhatsAppChats, startWhatsAppChat } from '#lib/server/whatsapp/chats.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  return { chats: listWhatsAppChats(event.locals.context.database, user.id) };
});

/** Starts a new chat, which is complete after a PUT with its details. */
export const POST: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  return { id: startWhatsAppChat(event.locals.context.database, user.id) };
});
