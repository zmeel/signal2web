import type { AuthenticatorTransport, WebAuthnCredential } from '@simplewebauthn/server';
import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';

export interface PasskeySummary {
  readonly id: string;
  readonly name: string;
  readonly createdAt: number;
  readonly lastUsedAt: number | null;
  readonly unlocksHistory: boolean;
}

interface CredentialRow {
  id: string;
  user_id: string;
  public_key: Uint8Array<ArrayBuffer>;
  counter: number;
  transports: string;
}

export interface StoredPasskey {
  readonly userId: string;
  readonly credential: WebAuthnCredential;
}

export function findPasskey(database: Database, id: string): StoredPasskey | undefined {
  const row = queryOne<CredentialRow>(database, 'SELECT * FROM passkeys WHERE id = ?', id);
  if (!row) return undefined;
  const transports = JSON.parse(row.transports) as AuthenticatorTransport[];
  const credential = { id: row.id, publicKey: row.public_key, counter: row.counter, transports };
  return { userId: row.user_id, credential };
}

export function listPasskeys(database: Database, userId: string): PasskeySummary[] {
  const sql = `
    SELECT id, name, created_at AS createdAt, last_used_at AS lastUsedAt,
           EXISTS (SELECT 1 FROM key_wraps WHERE passkey_id = passkeys.id) AS unlocksHistory
    FROM passkeys WHERE user_id = ? ORDER BY created_at`;
  const rows = queryAll<PasskeySummary>(database, sql, userId);
  return rows.map((row) => ({ ...row, unlocksHistory: Boolean(row.unlocksHistory) }));
}

export function insertPasskey(
  database: Database,
  userId: string,
  credential: WebAuthnCredential,
  name: string
): void {
  execute(
    database,
    `INSERT INTO passkeys (id, user_id, public_key, counter, transports, name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    credential.id,
    userId,
    credential.publicKey,
    credential.counter,
    JSON.stringify(credential.transports ?? []),
    name,
    Date.now()
  );
}

export function recordPasskeyUse(database: Database, id: string, counter: number): void {
  const sql = 'UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?';
  execute(database, sql, counter, Date.now(), id);
}

/** Requiring the owner's ID makes it impossible to remove somebody else's passkey. */
export function deletePasskey(database: Database, userId: string, id: string): boolean {
  return execute(database, 'DELETE FROM passkeys WHERE id = ? AND user_id = ?', id, userId) > 0;
}

export function deleteAllPasskeys(database: Database, userId: string): void {
  execute(database, 'DELETE FROM passkeys WHERE user_id = ?', userId);
}
