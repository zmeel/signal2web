import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { messageLookup } from '#lib/server/http/schemas.ts';
import { findImported } from '#lib/server/messaging/import-history.ts';
import type { RequestHandler } from './$types';

/** Tells which messages are stored already, so their files need not be uploaded again. */
export const POST: RequestHandler = endpoint(messageLookup, (event, lookup) => {
  const { user } = requireSession(event);
  return { ids: findImported(event.locals.context, user.id, event.params.id, lookup) };
});
