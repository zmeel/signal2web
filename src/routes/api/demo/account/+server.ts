import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { endpointWithoutInput, ownAudit, requireSession } from '#lib/server/http/endpoint.ts';
import { findSignalAccount } from '#lib/server/messaging/signal-accounts.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

/** Links an invented Signal account that comes with a few chats. */
export const POST: RequestHandler = endpointWithoutInput(async (event) => {
  const { user } = requireSession(event);
  const { database, masterKey, demo } = event.locals.context;
  if (!demo) throw new RequestError('not_found');
  if (findSignalAccount(database, masterKey, user.id)) throw new RequestError('already_linked');
  const accountId = demo.createAccountId();
  await event.locals.connections.link({ userId: user.id, accountId });
  recordAudit(database, 'signal_linked', ownAudit(event, user.id));
  demo.deliverHistory(accountId);
});
