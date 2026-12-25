import { inviteUser } from '#lib/server/accounts/administration.ts';
import { inviteLink } from '#lib/server/accounts/invites.ts';
import { adminAudit, endpoint } from '#lib/server/http/endpoint.ts';
import { newInvite } from '#lib/server/http/schemas.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(newInvite, (event, { isAdmin }) => {
  const by = adminAudit(event);
  const { config, database } = event.locals.context;
  return { link: inviteLink(config.origin, inviteUser(database, isAdmin, by)) };
});
