import { hashToken } from '../security/tokens.ts';
import { execute, inTransaction, queryAll, queryOne, type Database } from '../storage/database.ts';

/** A PIN is short, so this limit is what keeps it from being guessed. */
export const maximumAttempts = 5;

export interface NewDevicePin {
  readonly id: string;
  readonly device: string;
  /** Proves knowledge of the PIN; without the key in the browser it says nothing about it. */
  readonly verifier: string;
  readonly ciphertext: Uint8Array;
}

export interface DevicePinSummary {
  readonly id: string;
  readonly device: string;
  readonly lastUsedAt: number;
}

export type PinOutcome =
  | { readonly result: 'opened'; readonly ciphertext: Uint8Array }
  | { readonly result: 'wrong' | 'blocked' | 'unknown' };

export function saveDevicePin(database: Database, userId: string, pin: NewDevicePin): void {
  execute(
    database,
    `INSERT INTO device_pins (id, user_id, device, verifier_hash, ciphertext, last_used_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, id) DO UPDATE SET
       device = excluded.device, verifier_hash = excluded.verifier_hash,
       ciphertext = excluded.ciphertext, last_used_at = excluded.last_used_at,
       failed_attempts = 0`,
    ...[pin.id, userId, pin.device, hashToken(pin.verifier), pin.ciphertext, Date.now()]
  );
}

export function listDevicePins(database: Database, userId: string): DevicePinSummary[] {
  const sql = `SELECT id, device, last_used_at AS lastUsedAt
               FROM device_pins WHERE user_id = ? ORDER BY last_used_at DESC`;
  return queryAll(database, sql, userId);
}

/** Hands out the locked key for the right PIN only, and removes it after too many wrong ones. */
export function tryDevicePin(
  database: Database,
  userId: string,
  attempt: { id: string; verifier: string }
): PinOutcome {
  return inTransaction(database, () => {
    const ciphertext = openPin(database, userId, attempt);
    return ciphertext
      ? { result: 'opened', ciphertext }
      : { result: countFailure(database, userId, attempt.id) };
  });
}

function openPin(
  database: Database,
  userId: string,
  { id, verifier }: { id: string; verifier: string }
): Uint8Array | undefined {
  const sql = `UPDATE device_pins SET failed_attempts = 0, last_used_at = ?
               WHERE user_id = ? AND id = ? AND verifier_hash = ? RETURNING ciphertext`;
  const values = [Date.now(), userId, id, hashToken(verifier)];
  return queryOne<{ ciphertext: Uint8Array }>(database, sql, ...values)?.ciphertext;
}

function countFailure(
  database: Database,
  userId: string,
  id: string
): 'wrong' | 'blocked' | 'unknown' {
  const sql = `UPDATE device_pins SET failed_attempts = failed_attempts + 1
               WHERE user_id = ? AND id = ? RETURNING failed_attempts AS count`;
  const row = queryOne<{ count: number }>(database, sql, userId, id);
  if (!row) return 'unknown';
  if (row.count < maximumAttempts) return 'wrong';
  deleteDevicePin(database, userId, id);
  return 'blocked';
}

export function deleteDevicePin(database: Database, userId: string, id: string): boolean {
  return execute(database, 'DELETE FROM device_pins WHERE user_id = ? AND id = ?', userId, id) > 0;
}

export function deleteAllDevicePins(database: Database, userId: string): void {
  execute(database, 'DELETE FROM device_pins WHERE user_id = ?', userId);
}
