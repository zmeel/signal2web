import { encodeBytes } from '../http/encoding.ts';
import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';

export interface StoredReceipt {
  readonly messageId: string;
  readonly userId: string;
  readonly fingerprint: Uint8Array;
  readonly isRead: boolean;
  readonly sealed: Uint8Array;
}

/**
 * Keeps the newest state for each person. Signal can report that somebody received a message
 * after it reported that they read it, so that never goes back. Returns whether this was news.
 */
export function saveReceipt(database: Database, receipt: StoredReceipt): boolean {
  const { messageId, userId, fingerprint, isRead, sealed } = receipt;
  const sql = `INSERT INTO receipts (message_id, user_id, person_fingerprint, is_read, sealed)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT (message_id, person_fingerprint)
                 DO UPDATE SET is_read = excluded.is_read, sealed = excluded.sealed
                 WHERE excluded.is_read > is_read
               RETURNING 1`;
  const values = [messageId, userId, fingerprint, isRead ? 1 : 0, sealed];
  if (!queryOne(database, sql, ...values)) return false;
  countReceipts(database, userId, messageId);
  return true;
}

/** With the message itself, so that a page with messages does not have to count them. */
function countReceipts(database: Database, userId: string, messageId: string): void {
  const sql = `UPDATE messages SET (received_by, read_by) =
                 (SELECT count(*), sum(is_read) FROM receipts WHERE message_id = messages.id)
               WHERE id = ? AND user_id = ?`;
  execute(database, sql, messageId, userId);
}

/** From now on, it is known that nobody received this message yet. */
export function expectReceipts(database: Database, userId: string, messageId: string): void {
  const sql = 'UPDATE messages SET received_by = 0 WHERE id = ? AND user_id = ?';
  execute(database, sql, messageId, userId);
}

/** Who received and read a message. Each one is sealed. */
export function listReceipts(database: Database, userId: string, messageId: string): string[] {
  const sql = 'SELECT sealed FROM receipts WHERE message_id = ? AND user_id = ?';
  const rows = queryAll<{ sealed: Uint8Array }>(database, sql, messageId, userId);
  return rows.map(({ sealed }) => encodeBytes(sealed));
}
