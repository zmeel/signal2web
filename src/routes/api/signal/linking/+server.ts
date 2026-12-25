import {
  endpointWithoutInput,
  requireRecentSignIn,
  requireSession
} from '#lib/server/http/endpoint.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

/** How far linking the user's Signal account is. The page asks this every second. */
export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  return event.locals.linking?.status(user.id) ?? { state: 'idle' };
});

export const POST: RequestHandler = endpointWithoutInput(async (event) => {
  const { user } = requireRecentSignIn(event);
  if (!event.locals.linking) throw new RequestError('not_found');
  await event.locals.linking.start(user.id);
});

export const DELETE: RequestHandler = endpointWithoutInput(async (event) => {
  const { user } = requireSession(event);
  await event.locals.linking?.cancel(user.id);
});
