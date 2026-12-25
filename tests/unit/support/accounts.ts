import { randomBytes } from 'node:crypto';
import {
  replaceCredentials,
  type EnrolmentKeys
} from '../../../src/lib/server/accounts/enrolment.ts';
import { insertUser } from '../../../src/lib/server/accounts/users.ts';
import { createId, createToken } from '../../../src/lib/server/security/tokens.ts';
import { openDatabase, type Database } from '../../../src/lib/server/storage/database.ts';

export function openTestDatabase(): Database {
  return openDatabase(':memory:');
}

export interface TestUser {
  readonly id: string;
  readonly passkeyId: string;
  readonly keys: EnrolmentKeys;
}

export function createKeys(): EnrolmentKeys {
  return {
    publicKey: randomBytes(32),
    recovery: { verifier: createToken(), wrap: randomBytes(72) },
    passkeyWrap: randomBytes(72),
    passphrase: { salt: randomBytes(16), wrap: randomBytes(72) }
  };
}

export function createPasskey() {
  const credential = { id: createId(), publicKey: new Uint8Array(77), counter: 0 };
  return { credential, name: 'Test passkey' };
}

export function addTestUser(database: Database, name: string, isAdmin = false): TestUser {
  const id = createId();
  const keys = createKeys();
  const passkey = createPasskey();
  insertUser(database, { id, name, isAdmin });
  replaceCredentials(database, id, passkey, keys);
  return { id, passkeyId: passkey.credential.id, keys };
}
