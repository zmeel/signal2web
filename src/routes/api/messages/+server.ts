import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { requestedPosition } from '#lib/server/http/message-page.ts';
import { listMessages } from '#lib/server/messaging/messages.ts';
import type { RequestHandler } from './$types';

/** Large pages: searching happens in the browser, which has to open every message. */
const pageSize = 500;

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const page = { before: requestedPosition(event), size: pageSize };
  return listMessages(event.locals.context.database, user.id, page);
});
