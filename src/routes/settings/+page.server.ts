import { listAuditEntriesAbout } from '#lib/server/accounts/audit-log.ts';
import { listDevicePins } from '#lib/server/accounts/device-pins.ts';
import { listPasskeys } from '#lib/server/accounts/passkeys.ts';
import { listSessions } from '#lib/server/accounts/sessions.ts';
import { requireSession } from '#lib/server/http/endpoint.ts';
import { hasSubscription } from '#lib/server/notifications/subscriptions.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
  const { id: currentSessionId, user } = requireSession(event);
  const { database, pushPublicKey } = event.locals.context;
  return {
    userId: user.id,
    currentSessionId,
    push: { publicKey: pushPublicKey, isOn: hasSubscription(database, currentSessionId) },
    passkeys: listPasskeys(database, user.id),
    devicePins: listDevicePins(database, user.id),
    sessions: listSessions(database, user.id),
    activity: listAuditEntriesAbout(database, user.id, 20)
  };
};
