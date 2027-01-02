import { resetUser } from '#lib/server/accounts/administration.ts';
import { inviteLink } from '#lib/server/accounts/invites.ts';
import { adminAudit, endpointWithoutInput } from '#lib/server/http/endpoint.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpointWithoutInput(async (event) => {
  const by = adminAudit(event);
  const { config, database } = event.locals.context;
  const token = resetUser(database, event.params.id, by);
  await event.locals.connections.unlink(event.params.id);
  await event.locals.context.whatsappFiles.deleteAll(event.params.id);
  return { link: inviteLink(config.origin, token) };
});
