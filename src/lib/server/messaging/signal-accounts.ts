import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';
import type { MasterKey } from '../security/master-key.ts';

export interface SignalAccount {
  readonly userId: string;
  readonly number: string;
}

interface AccountRow {
  user_id: string;
  encrypted_number: Uint8Array;
}

function numberContext(userId: string): string {
  return `signal-number/${userId}`;
}

function toAccount(masterKey: MasterKey, row: AccountRow): SignalAccount {
  const number = masterKey.decrypt(row.encrypted_number, numberContext(row.user_id));
  return { userId: row.user_id, number };
}

export function insertSignalAccount(
  database: Database,
  masterKey: MasterKey,
  { userId, number }: SignalAccount
): void {
  execute(
    database,
    `INSERT INTO signal_accounts (user_id, encrypted_number, number_fingerprint, linked_at)
     VALUES (?, ?, ?, ?)`,
    userId,
    masterKey.encrypt(number, numberContext(userId)),
    masterKey.fingerprint('signal-number', number),
    Date.now()
  );
}

export function findSignalAccount(
  database: Database,
  masterKey: MasterKey,
  userId: string
): SignalAccount | undefined {
  const sql = 'SELECT user_id, encrypted_number FROM signal_accounts WHERE user_id = ?';
  const row = queryOne<AccountRow>(database, sql, userId);
  return row && toAccount(masterKey, row);
}

export function listSignalAccounts(database: Database, masterKey: MasterKey): SignalAccount[] {
  const rows = queryAll<AccountRow>(
    database,
    'SELECT user_id, encrypted_number FROM signal_accounts'
  );
  return rows.map((row) => toAccount(masterKey, row));
}

/** Also removes all chats, messages and attachment records of this user. */
export function deleteSignalAccount(database: Database, userId: string): void {
  execute(database, 'DELETE FROM signal_accounts WHERE user_id = ?', userId);
}
