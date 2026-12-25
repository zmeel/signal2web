import { enrolWithRecoveryCode } from '#lib/server/accounts/enrol-user.ts';
import { endpoint } from '#lib/server/http/endpoint.ts';
import { recoveryCompletion } from '#lib/server/http/schemas.ts';
import { startSession } from '#lib/server/http/start-session.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(recoveryCompletion, async (event, input) => {
  const { context, clientAddress } = event.locals;
  const { userId, passkeyId } = await enrolWithRecoveryCode(context, input, clientAddress);
  startSession(event, userId, passkeyId);
});
