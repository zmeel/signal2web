import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { chatAddress } from '#lib/server/http/schemas.ts';
import { acceptIdentity } from '#lib/server/messaging/identity.ts';
import type { RequestHandler } from './$types';

/** Accepts the new safety number of the contact. */
export const POST: RequestHandler = endpoint(chatAddress, async (event, { address }) => {
  const { user } = requireSession(event);
  await acceptIdentity(event.locals.context, user.id, event.params.id, address);
});
