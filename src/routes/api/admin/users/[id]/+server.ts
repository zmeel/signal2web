import { changeUserDisabled, removeUser } from '#lib/server/accounts/administration.ts';
import { adminAudit, endpoint, endpointWithoutInput } from '#lib/server/http/endpoint.ts';
import { userChange } from '#lib/server/http/schemas.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = endpoint(userChange, (event, { isDisabled }) => {
  const by = adminAudit(event);
  changeUserDisabled(event.locals.context.database, event.params.id, isDisabled, by);
});

export const DELETE: RequestHandler = endpointWithoutInput(async (event) => {
  const by = adminAudit(event);
  removeUser(event.locals.context.database, event.params.id, by);
  await event.locals.connections.unlink(event.params.id);
  await event.locals.context.whatsappFiles.deleteAll(event.params.id);
});
