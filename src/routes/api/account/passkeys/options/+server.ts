import { listPasskeys } from '#lib/server/accounts/passkeys.ts';
import { endpointWithoutInput, requireRecentSignIn } from '#lib/server/http/endpoint.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireRecentSignIn(event);
  const { database, webAuthn } = event.locals.context;
  const existing = listPasskeys(database, user.id).map(({ id }) => id);
  return webAuthn.registrationOptions(user, `add:${user.id}`, existing);
});
