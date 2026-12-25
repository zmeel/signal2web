import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { savePasskeyWrap } from '#lib/server/accounts/enrolment.ts';
import { insertPasskey } from '#lib/server/accounts/passkeys.ts';
import { endpoint, ownAudit, requireRecentSignIn } from '#lib/server/http/endpoint.ts';
import { passkeyAddition } from '#lib/server/http/schemas.ts';
import { RequestError } from '#lib/server/request-error.ts';
import { inTransaction } from '#lib/server/storage/database.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(passkeyAddition, async (event, input) => {
  const { user } = requireRecentSignIn(event);
  const { database, webAuthn } = event.locals.context;
  const credential = await webAuthn.verifyRegistration(input.registration, `add:${user.id}`);
  if (!credential) throw new RequestError('invalid_request');
  inTransaction(database, () => {
    insertPasskey(database, user.id, credential, input.passkeyName);
    if (input.passkeyWrap) savePasskeyWrap(database, user.id, credential.id, input.passkeyWrap);
    recordAudit(database, 'passkey_added', ownAudit(event, user.id));
  });
});
