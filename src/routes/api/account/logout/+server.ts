import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { deleteSession } from '#lib/server/accounts/sessions.ts';
import { endpointWithoutInput, ownAudit, requireSession } from '#lib/server/http/endpoint.ts';
import { clearSessionToken } from '#lib/server/http/session-cookie.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpointWithoutInput((event) => {
  const { id, user } = requireSession(event);
  const { database } = event.locals.context;
  deleteSession(database, user.id, id);
  recordAudit(database, 'signed_out', ownAudit(event, user.id));
  clearSessionToken(event.cookies);
});
