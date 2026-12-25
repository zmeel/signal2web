import { findPublicKey, listKeyWraps, type WrapMethod } from '../accounts/key-wraps.ts';
import { RequestError } from '../request-error.ts';
import type { Database } from '../storage/database.ts';
import { encodeBytes } from './encoding.ts';

/** A user's private key as locked with the given methods, ready to send to the browser. */
export function describeLockedKeys(
  database: Database,
  userId: string,
  methods: readonly WrapMethod[]
) {
  const publicKey = findPublicKey(database, userId);
  if (!publicKey) throw new RequestError('not_found');
  const wraps = listKeyWraps(database, userId).filter(({ method }) => methods.includes(method));
  return {
    publicKey: encodeBytes(publicKey),
    wraps: wraps.map(({ method, passkeyId, salt, ciphertext }) => ({
      method,
      passkeyId,
      salt: salt && encodeBytes(salt),
      ciphertext: encodeBytes(ciphertext)
    }))
  };
}
