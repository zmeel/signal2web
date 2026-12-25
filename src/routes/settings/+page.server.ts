import { listAuditEntriesAbout } from '#lib/server/accounts/audit-log.ts';
import { listPasskeys } from '#lib/server/accounts/passkeys.ts';
import { listSessions } from '#lib/server/accounts/sessions.ts';
import { requireSession } from '#lib/server/http/endpoint.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
  const { id: currentSessionId, user } = requireSession(event);
  const { database } = event.locals.context;
  return {
    currentSessionId,
    passkeys: listPasskeys(database, user.id),
    sessions: listSessions(database, user.id),
    activity: listAuditEntriesAbout(database, user.id, 20)
  };
};
