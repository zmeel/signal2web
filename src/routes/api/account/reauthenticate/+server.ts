import { markAuthenticated } from '#lib/server/accounts/sessions.ts';
import { authenticate } from '#lib/server/accounts/sign-in.ts';
import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { signIn } from '#lib/server/http/schemas.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(signIn, async (event, { authentication }) => {
  const session = requireSession(event);
  const { context } = event.locals;
  const { userId } = await authenticate(context, authentication);
  // Someone else's valid passkey must not vouch for this session.
  if (userId !== session.user.id) throw new RequestError('sign_in_failed');
  markAuthenticated(context.database, session.id);
});
