import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { savePassphraseKeys } from '#lib/server/accounts/enrolment.ts';
import { endpoint, ownAudit, requireRecentSignIn } from '#lib/server/http/endpoint.ts';
import { passphraseKeys } from '#lib/server/http/schemas.ts';
import { inTransaction } from '#lib/server/storage/database.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = endpoint(passphraseKeys, (event, keys) => {
  const { user } = requireRecentSignIn(event);
  const { database } = event.locals.context;
  inTransaction(database, () => {
    savePassphraseKeys(database, user.id, keys);
    recordAudit(database, 'passphrase_changed', ownAudit(event, user.id));
  });
});
