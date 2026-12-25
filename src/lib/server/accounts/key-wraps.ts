import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';

export type WrapMethod = 'passkey' | 'passphrase' | 'recovery';

/** A user's private key, locked with a secret that only the user has. */
export interface KeyWrap {
  readonly method: WrapMethod;
  readonly passkeyId: string | null;
  readonly salt: Uint8Array | null;
  readonly ciphertext: Uint8Array;
}

export function listKeyWraps(database: Database, userId: string): KeyWrap[] {
  const sql = `SELECT method, passkey_id AS passkeyId, salt, ciphertext
               FROM key_wraps WHERE user_id = ?`;
  return queryAll(database, sql, userId);
}

export function saveKeyWrap(database: Database, userId: string, wrap: KeyWrap): void {
  execute(
    database,
    `INSERT INTO key_wraps (user_id, method, passkey_id, salt, ciphertext) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, method, ifnull(passkey_id, ''))
     DO UPDATE SET salt = excluded.salt, ciphertext = excluded.ciphertext`,
    userId,
    wrap.method,
    wrap.passkeyId,
    wrap.salt,
    wrap.ciphertext
  );
}

export function deleteKeyWraps(database: Database, userId: string): void {
  execute(database, 'DELETE FROM key_wraps WHERE user_id = ?', userId);
}

export function findPublicKey(database: Database, userId: string): Uint8Array | undefined {
  const sql = 'SELECT public_key AS publicKey FROM users WHERE id = ? AND public_key IS NOT NULL';
  return queryOne<{ publicKey: Uint8Array }>(database, sql, userId)?.publicKey;
}

export function setPublicKey(database: Database, userId: string, publicKey: Uint8Array): void {
  execute(database, 'UPDATE users SET public_key = ? WHERE id = ?', publicKey, userId);
}
