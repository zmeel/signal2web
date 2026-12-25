import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { deleteOtherSessions } from '#lib/server/accounts/sessions.ts';
import { endpointWithoutInput, ownAudit, requireSession } from '#lib/server/http/endpoint.ts';
import type { RequestHandler } from './$types';

/** Signs out everywhere except here. */
export const DELETE: RequestHandler = endpointWithoutInput((event) => {
  const { id, user } = requireSession(event);
  const { database } = event.locals.context;
  deleteOtherSessions(database, user.id, id);
  recordAudit(database, 'session_revoked', ownAudit(event, user.id));
});
