import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { chatToImport } from '#lib/server/http/schemas.ts';
import { importChat } from '#lib/server/messaging/import-history.ts';
import type { RequestHandler } from './$types';

/** Prepares a chat for older messages, or finds the one that exists. */
export const POST: RequestHandler = endpoint(chatToImport, (event, chat) => {
  const { user } = requireSession(event);
  return { chatId: importChat(event.locals.context, user.id, chat) };
});
