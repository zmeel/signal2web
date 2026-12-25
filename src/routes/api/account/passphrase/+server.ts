import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { savePassphraseKeys } from '#lib/server/accounts/enrolment.ts';
import {
  endpoint,
  endpointWithoutInput,
  ownAudit,
  requireRecentSignIn
} from '#lib/server/http/endpoint.ts';
import { describeLockedKeys } from '#lib/server/http/locked-keys.ts';
import { passphraseKeys } from '#lib/server/http/schemas.ts';
import { inTransaction } from '#lib/server/storage/database.ts';
import type { RequestHandler } from './$types';

/** A stolen session alone must not be enough to take this away and guess the passphrase. */
export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireRecentSignIn(event);
  return describeLockedKeys(event.locals.context.database, user.id, ['passphrase']);
});

export const PUT: RequestHandler = endpoint(passphraseKeys, (event, keys) => {
  const { user } = requireRecentSignIn(event);
  const { database } = event.locals.context;
  inTransaction(database, () => {
    savePassphraseKeys(database, user.id, keys);
    recordAudit(database, 'passphrase_changed', ownAudit(event, user.id));
  });
});
