import { findPublicKey, listKeyWraps } from '#lib/server/accounts/key-wraps.ts';
import { encodeBytes } from '#lib/server/http/encoding.ts';
import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { database } = event.locals.context;
  const publicKey = findPublicKey(database, user.id);
  if (!publicKey) throw new RequestError('not_found');
  const wraps = listKeyWraps(database, user.id).map((wrap) => ({
    method: wrap.method,
    passkeyId: wrap.passkeyId,
    salt: wrap.salt && encodeBytes(wrap.salt),
    ciphertext: encodeBytes(wrap.ciphertext)
  }));
  return { publicKey: encodeBytes(publicKey), wraps };
});
