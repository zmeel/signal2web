import { resetUser } from '#lib/server/accounts/administration.ts';
import { inviteLink } from '#lib/server/accounts/invites.ts';
import { adminAudit, endpointWithoutInput } from '#lib/server/http/endpoint.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpointWithoutInput((event) => {
  const by = adminAudit(event);
  const { config, database } = event.locals.context;
  return { link: inviteLink(config.origin, resetUser(database, event.params.id, by)) };
});
