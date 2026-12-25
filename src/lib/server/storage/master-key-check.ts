import type { MasterKey } from '../security/master-key.ts';
import { execute, queryOne, type Database } from './database.ts';

/** Stops at once with the wrong key, instead of mixing data under two different keys. */
export function requireMatchingMasterKey(database: Database, masterKey: MasterKey): void {
  const expected = masterKey.fingerprint('master-key-check');
  const sql = 'SELECT fingerprint FROM master_key_check';
  const stored = queryOne<{ fingerprint: Uint8Array }>(database, sql)?.fingerprint;
  if (!stored) execute(database, 'INSERT INTO master_key_check VALUES (?)', expected);
  else if (!Buffer.from(stored).equals(expected)) {
    throw new Error('This master key does not belong to this database.');
  }
}
