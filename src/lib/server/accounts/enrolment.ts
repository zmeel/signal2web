import type { WebAuthnCredential } from '@simplewebauthn/server';
import type { Database } from '../storage/database.ts';
import { execute } from '../storage/database.ts';
import { deleteAllDevicePins } from './device-pins.ts';
import { deleteKeyWraps, saveKeyWrap, setPublicKey } from './key-wraps.ts';
import { deleteAllPasskeys, insertPasskey } from './passkeys.ts';
import { deleteAllSessions } from './sessions.ts';
import { hashToken } from '../security/tokens.ts';

/** Locked keys made by the browser. The server can store these but not open them. */
export interface EnrolmentKeys {
  readonly publicKey: Uint8Array;
  readonly recovery: RecoveryKeys;
  readonly passkeyWrap: Uint8Array | null;
  readonly passphrase: PassphraseKeys | null;
}

export interface RecoveryKeys {
  /** Proves knowledge of the recovery code without revealing it. */
  readonly verifier: string;
  readonly wrap: Uint8Array;
}

export interface PassphraseKeys {
  readonly salt: Uint8Array;
  readonly wrap: Uint8Array;
}

export interface NewPasskey {
  readonly credential: WebAuthnCredential;
  readonly name: string;
}

/**
 * Gives a user a complete new set of credentials. Everything that existed before
 * is removed, because it may be in the hands of whoever has the lost device.
 */
export function replaceCredentials(
  database: Database,
  userId: string,
  passkey: NewPasskey,
  keys: EnrolmentKeys
): void {
  removeCredentials(database, userId);
  setPublicKey(database, userId, keys.publicKey);
  insertPasskey(database, userId, passkey.credential, passkey.name);
  saveRecoveryKeys(database, userId, keys.recovery);
  if (keys.passkeyWrap) {
    savePasskeyWrap(database, userId, passkey.credential.id, keys.passkeyWrap);
  }
  if (keys.passphrase) savePassphraseKeys(database, userId, keys.passphrase);
}

export function removeCredentials(database: Database, userId: string): void {
  deleteAllSessions(database, userId);
  deleteKeyWraps(database, userId);
  deleteAllDevicePins(database, userId);
  deleteAllPasskeys(database, userId);
  const sql = 'UPDATE users SET public_key = NULL, recovery_verifier_hash = NULL WHERE id = ?';
  execute(database, sql, userId);
}

export function savePasskeyWrap(
  database: Database,
  userId: string,
  passkeyId: string,
  ciphertext: Uint8Array
): void {
  saveKeyWrap(database, userId, { method: 'passkey', passkeyId, salt: null, ciphertext });
}

export function savePassphraseKeys(database: Database, userId: string, keys: PassphraseKeys): void {
  const { salt, wrap: ciphertext } = keys;
  saveKeyWrap(database, userId, { method: 'passphrase', passkeyId: null, salt, ciphertext });
}

export function saveRecoveryKeys(database: Database, userId: string, keys: RecoveryKeys): void {
  const wrap = { passkeyId: null, salt: null, ciphertext: keys.wrap };
  saveKeyWrap(database, userId, { method: 'recovery', ...wrap });
  const sql = 'UPDATE users SET recovery_verifier_hash = ? WHERE id = ?';
  execute(database, sql, hashToken(keys.verifier), userId);
}
