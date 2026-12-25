import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { deletePasskey, listPasskeys } from '#lib/server/accounts/passkeys.ts';
import { endpointWithoutInput, ownAudit, requireRecentSignIn } from '#lib/server/http/endpoint.ts';
import { RequestError } from '#lib/server/request-error.ts';
import { inTransaction } from '#lib/server/storage/database.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireRecentSignIn(event);
  const { database } = event.locals.context;
  inTransaction(database, () => {
    if (listPasskeys(database, user.id).length <= 1) throw new RequestError('last_passkey');
    if (!deletePasskey(database, user.id, event.params.id)) throw new RequestError('not_found');
    recordAudit(database, 'passkey_removed', ownAudit(event, user.id));
  });
});
