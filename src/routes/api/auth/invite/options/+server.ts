import { enrolmentPurpose, requireInvitedName } from '#lib/server/accounts/enrol-user.ts';
import { requireInvite } from '#lib/server/accounts/invites.ts';
import { endpoint } from '#lib/server/http/endpoint.ts';
import { inviteStart } from '#lib/server/http/schemas.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(inviteStart, ({ locals }, input) => {
  const { context } = locals;
  const invite = requireInvite(context.database, input.token);
  const name = requireInvitedName(context, invite, input.name);
  const user = { id: invite.userId, name };
  return context.webAuthn.registrationOptions(user, enrolmentPurpose(user.id));
});
