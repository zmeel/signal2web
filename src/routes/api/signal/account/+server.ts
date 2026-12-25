import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import {
  endpointWithoutInput,
  ownAudit,
  requireRecentSignIn,
  requireSession
} from '#lib/server/http/endpoint.ts';
import { findSignalAccount } from '#lib/server/messaging/signal-accounts.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { database, masterKey } = event.locals.context;
  return { isLinked: findSignalAccount(database, masterKey, user.id) !== undefined };
});

export const DELETE: RequestHandler = endpointWithoutInput(async (event) => {
  const { user } = requireRecentSignIn(event);
  const { database, masterKey } = event.locals.context;
  if (!findSignalAccount(database, masterKey, user.id)) throw new RequestError('not_found');
  await event.locals.connections.unlink(user.id);
  recordAudit(database, 'signal_unlinked', ownAudit(event, user.id));
});
