import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { archiving } from '#lib/server/http/schemas.ts';
import { archiveMessages } from '#lib/server/messaging/archive.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(archiving, (event, { ids, isArchived }) => {
  const { user } = requireSession(event);
  archiveMessages(event.locals.context, user.id, ids, isArchived);
});
