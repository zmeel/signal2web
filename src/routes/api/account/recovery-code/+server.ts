import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { saveRecoveryKeys } from '#lib/server/accounts/enrolment.ts';
import { endpoint, ownAudit, requireRecentSignIn } from '#lib/server/http/endpoint.ts';
import { recoveryKeys } from '#lib/server/http/schemas.ts';
import { inTransaction } from '#lib/server/storage/database.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = endpoint(recoveryKeys, (event, keys) => {
  const { user } = requireRecentSignIn(event);
  const { database } = event.locals.context;
  inTransaction(database, () => {
    saveRecoveryKeys(database, user.id, keys);
    recordAudit(database, 'recovery_code_replaced', ownAudit(event, user.id));
  });
});
