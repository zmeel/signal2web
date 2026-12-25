import { queryOne, type Database } from '../storage/database.ts';
import { hashToken } from '../security/tokens.ts';
import { RequestError } from '../request-error.ts';
import { findPublicKey, listKeyWraps } from './key-wraps.ts';

export interface RecoverableUser {
  readonly id: string;
  readonly name: string;
}

/** The verifier is derived from a 160-bit random code, so it also identifies the user. */
export function requireUserByRecoveryVerifier(
  database: Database,
  verifier: string
): RecoverableUser {
  const sql = 'SELECT id, name FROM users WHERE recovery_verifier_hash = ? AND is_disabled = 0';
  const user = queryOne<RecoverableUser>(database, sql, hashToken(verifier));
  if (!user) throw new RequestError('recovery_failed');
  return user;
}

export function requireRecoveryKeys(
  database: Database,
  userId: string
): { publicKey: Uint8Array; wrap: Uint8Array } {
  const publicKey = findPublicKey(database, userId);
  const wrap = listKeyWraps(database, userId).find(({ method }) => method === 'recovery');
  if (!publicKey || !wrap) throw new RequestError('recovery_failed');
  return { publicKey, wrap: wrap.ciphertext };
}
