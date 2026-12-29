import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { deleteDevicePin } from '#lib/server/accounts/device-pins.ts';
import { endpointWithoutInput, ownAudit, requireSession } from '#lib/server/http/endpoint.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { database } = event.locals.context;
  if (!deleteDevicePin(database, user.id, event.params.id)) throw new RequestError('not_found');
  recordAudit(database, 'pin_removed', ownAudit(event, user.id));
});
