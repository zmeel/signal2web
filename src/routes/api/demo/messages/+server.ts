import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { findSignalAccount } from '#lib/server/messaging/signal-accounts.ts';
import { RequestError } from '#lib/server/request-error.ts';
import { extraDemoMessage } from '#lib/server/signal/demo-messages.ts';
import type { RequestHandler } from './$types';

/** Makes one more invented message arrive, to try out live updates. */
export const POST: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { database, masterKey, demo } = event.locals.context;
  const account = findSignalAccount(database, masterKey, user.id);
  if (!account || !demo) throw new RequestError('not_found');
  demo.deliver(account.accountId, extraDemoMessage);
});
