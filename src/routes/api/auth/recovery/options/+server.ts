import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { enrolmentPurpose } from '#lib/server/accounts/enrol-user.ts';
import {
  requireRecoveryKeys,
  requireUserByRecoveryVerifier
} from '#lib/server/accounts/recovery.ts';
import { endpoint } from '#lib/server/http/endpoint.ts';
import { encodeBytes } from '#lib/server/http/encoding.ts';
import { recoveryStart } from '#lib/server/http/schemas.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(recoveryStart, async ({ locals }, { verifier }) => {
  const { context, clientAddress } = locals;
  try {
    const user = requireUserByRecoveryVerifier(context.database, verifier);
    const { publicKey, wrap } = requireRecoveryKeys(context.database, user.id);
    const purpose = enrolmentPurpose(user.id);
    const registration = await context.webAuthn.registrationOptions(user, purpose);
    return { registration, publicKey: encodeBytes(publicKey), wrap: encodeBytes(wrap) };
  } catch (error) {
    recordAudit(context.database, 'recovery_failed', { clientAddress });
    throw error;
  }
});
