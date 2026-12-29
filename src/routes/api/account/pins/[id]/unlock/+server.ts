import { recordAudit } from '#lib/server/accounts/audit-log.ts';
import { tryDevicePin } from '#lib/server/accounts/device-pins.ts';
import { findPublicKey } from '#lib/server/accounts/key-wraps.ts';
import { encodeBytes } from '#lib/server/http/encoding.ts';
import { endpoint, ownAudit, requireSession } from '#lib/server/http/endpoint.ts';
import { pinAttempt } from '#lib/server/http/schemas.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(pinAttempt, (event, { verifier }) => {
  const { user } = requireSession(event);
  const { database } = event.locals.context;
  const outcome = tryDevicePin(database, user.id, { id: event.params.id ?? '', verifier });
  if (outcome.result === 'blocked') recordAudit(database, 'pin_blocked', ownAudit(event, user.id));
  if (outcome.result === 'wrong') throw new RequestError('wrong_pin');
  const publicKey = findPublicKey(database, user.id);
  if (outcome.result !== 'opened' || !publicKey) throw new RequestError('pin_blocked');
  return { publicKey: encodeBytes(publicKey), ciphertext: encodeBytes(outcome.ciphertext) };
});
