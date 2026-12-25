import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { archiving } from '#lib/server/http/schemas.ts';
import { archiveChats } from '#lib/server/messaging/archive.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(archiving, (event, { ids, isArchived }) => {
  const { user } = requireSession(event);
  archiveChats(event.locals.context, user.id, ids, isArchived);
});
