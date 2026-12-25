import { generateVAPIDKeys } from 'web-push';
import type { MasterKey } from '../security/master-key.ts';
import { execute, queryOne, type Database } from '../storage/database.ts';

/** Proves to push services that a notification comes from this server. */
export interface PushKey {
  readonly publicKey: string;
  readonly privateKey: string;
}

const context = 'push-key';

interface PushKeyRow {
  public_key: string;
  encrypted_private_key: Uint8Array;
}

function createPushKey(database: Database, masterKey: MasterKey): PushKey {
  const { publicKey, privateKey } = generateVAPIDKeys();
  const encrypted = masterKey.encrypt(privateKey, context);
  execute(database, 'INSERT INTO push_key VALUES (?, ?)', publicKey, encrypted);
  return { publicKey, privateKey };
}

/** Browsers tie their subscription to this key, so it has to stay the same. */
export function loadPushKey(database: Database, masterKey: MasterKey): PushKey {
  const row = queryOne<PushKeyRow>(database, 'SELECT * FROM push_key');
  if (!row) return createPushKey(database, masterKey);
  const privateKey = masterKey.decrypt(row.encrypted_private_key, context);
  return { publicKey: row.public_key, privateKey };
}
