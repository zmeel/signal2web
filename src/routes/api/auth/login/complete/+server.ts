import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { authenticate } from '#lib/server/accounts/sign-in.ts';
import { endpoint, ownAudit } from '#lib/server/http/endpoint.ts';
import { signIn } from '#lib/server/http/schemas.ts';
import { startSession } from '#lib/server/http/start-session.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(signIn, async (event, { authentication }) => {
  const { context, clientAddress } = event.locals;
  try {
    const { userId, passkeyId } = await authenticate(context, authentication);
    startSession(event, userId, passkeyId);
    recordAudit(context.database, 'signed_in', ownAudit(event, userId));
  } catch (error) {
    recordAudit(context.database, 'sign_in_failed', { clientAddress });
    throw error;
  }
});
