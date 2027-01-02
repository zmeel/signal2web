import { endpoint, endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { whatsAppChat } from '#lib/server/http/schemas.ts';
import { deleteWhatsAppChat, saveWhatsAppChat } from '#lib/server/whatsapp/chats.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = endpoint(whatsAppChat, async (event, update) => {
  const { user } = requireSession(event);
  await saveWhatsAppChat(event.locals.context, user.id, event.params.id, update);
});

export const DELETE: RequestHandler = endpointWithoutInput(async (event) => {
  const { user } = requireSession(event);
  await deleteWhatsAppChat(event.locals.context, user.id, event.params.id);
});
