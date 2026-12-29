import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { describeLockedKeys } from '#lib/server/http/locked-keys.ts';
import type { RequestHandler } from './$types';

/** Leaves out the passphrase and PINs, because someone could try to guess those. */
export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  return describeLockedKeys(event.locals.context.database, user.id, ['passkey', 'recovery']);
});
