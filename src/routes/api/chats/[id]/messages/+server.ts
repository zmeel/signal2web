import { endpoint, endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { requestedStart } from '#lib/server/http/message-page.ts';
import { outgoingMessage } from '#lib/server/http/schemas.ts';
import { requireChat } from '#lib/server/messaging/chats.ts';
import { listMessages } from '#lib/server/messaging/messages.ts';
import { sendMessage } from '#lib/server/messaging/send-message.ts';
import type { RequestHandler } from './$types';

const pageSize = 50;

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { database } = event.locals.context;
  const { id: chatId } = requireChat(database, user.id, event.params.id);
  const request = { chatId, isArchived: false, ...requestedStart(event), size: pageSize };
  return listMessages(database, user.id, request);
});

export const POST: RequestHandler = endpoint(outgoingMessage, (event, message) => {
  const { user } = requireSession(event);
  return sendMessage(event.locals.context, user.id, event.params.id, message);
});
