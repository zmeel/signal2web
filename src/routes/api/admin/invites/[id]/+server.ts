import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { deleteInvite } from '#lib/server/accounts/invites.ts';
import { adminAudit, endpointWithoutInput } from '#lib/server/http/endpoint.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = endpointWithoutInput((event) => {
  const by = adminAudit(event);
  const { database } = event.locals.context;
  if (!deleteInvite(database, event.params.id)) throw new RequestError('not_found');
  recordAudit(database, 'invite_revoked', by);
});
