import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { saveDevicePin } from '#lib/server/accounts/device-pins.ts';
import { describeDevice } from '#lib/server/http/device-label.ts';
import { endpoint, ownAudit, requireRecentSignIn } from '#lib/server/http/endpoint.ts';
import { devicePin } from '#lib/server/http/schemas.ts';
import { inTransaction } from '#lib/server/storage/database.ts';
import type { RequestHandler } from './$types';

/** Sets or replaces the PIN for the browser that asks. */
export const PUT: RequestHandler = endpoint(devicePin, (event, { id, verifier, wrap }) => {
  const { user } = requireRecentSignIn(event);
  const { database } = event.locals.context;
  const device = describeDevice(event.request.headers.get('user-agent'));
  inTransaction(database, () => {
    saveDevicePin(database, user.id, { id, device, verifier, ciphertext: wrap });
    recordAudit(database, 'pin_set', ownAudit(event, user.id));
  });
});
