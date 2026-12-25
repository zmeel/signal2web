import { endpoint, endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { pushSubscription } from '#lib/server/http/schemas.ts';
import { deleteSubscription, saveSubscription } from '#lib/server/notifications/subscriptions.ts';
import type { RequestHandler } from './$types';

/** Turns notifications on for the browser of this session. */
export const PUT: RequestHandler = endpoint(pushSubscription, (event, { endpoint: address }) => {
  const { id: sessionId } = requireSession(event);
  const { database, masterKey } = event.locals.context;
  saveSubscription(database, masterKey, { sessionId, endpoint: address });
});

export const DELETE: RequestHandler = endpointWithoutInput((event) => {
  const { id } = requireSession(event);
  deleteSubscription(event.locals.context.database, id);
});
