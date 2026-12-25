import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { listContacts } from '#lib/server/messaging/start-chat.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput(async (event) => {
  const { user } = requireSession(event);
  return { contacts: await listContacts(event.locals.context, user.id) };
});
