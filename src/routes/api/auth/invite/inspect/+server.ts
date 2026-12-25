import { requireInvite } from '#lib/server/accounts/invites.ts';
import { findUser } from '#lib/server/accounts/users.ts';
import { endpoint } from '#lib/server/http/endpoint.ts';
import { inviteToken } from '#lib/server/http/schemas.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(inviteToken, ({ locals }, { token }) => {
  const { database } = locals.context;
  const { kind, userId } = requireInvite(database, token);
  return { kind, name: findUser(database, userId)?.name ?? '' };
});
