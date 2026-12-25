import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import type { RequestHandler } from './$types';

/** Sends a notification to the browser of this session, to find out whether that works. */
export const POST: RequestHandler = endpointWithoutInput(async (event) => {
  const { id, user } = requireSession(event);
  await event.locals.context.notifications.sendTest(user.id, id);
});
