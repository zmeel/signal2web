import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { listContacts } from '#lib/server/messaging/start-chat.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  return listContacts(event.locals.context, user.id);
});
