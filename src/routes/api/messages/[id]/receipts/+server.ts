import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { findMessage } from '#lib/server/messaging/messages.ts';
import { listReceipts } from '#lib/server/messaging/receipts.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { database } = event.locals.context;
  const message = findMessage(database, user.id, event.params.id);
  if (!message) throw new RequestError('not_found');
  return { receipts: listReceipts(database, user.id, message.id) };
});
