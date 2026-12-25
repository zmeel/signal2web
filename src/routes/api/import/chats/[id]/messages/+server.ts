import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { messageImport } from '#lib/server/http/schemas.ts';
import { importMessages } from '#lib/server/messaging/import-history.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(messageImport, (event, { address, messages }) => {
  const { user } = requireSession(event);
  const target = { userId: user.id, chatId: event.params.id, address };
  return { stored: importMessages(event.locals.context, target, messages) };
});
