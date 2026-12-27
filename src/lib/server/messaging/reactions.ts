import { encodeBytes } from '../http/encoding.ts';
import { execute, queryAll, type Database } from '../storage/database.ts';

export interface StoredReaction {
  readonly messageId: string;
  readonly userId: string;
  readonly fingerprint: Uint8Array;
  readonly sealed: Uint8Array;
}

/**
 * The sealed reactions by the ID of their message, oldest first. One query for all messages
 * together is much faster, because a page can hold hundreds of them.
 */
export function listReactions(
  database: Database,
  userId: string,
  messageIds: readonly string[]
): ReadonlyMap<string, string[]> {
  const sql = `SELECT message_id AS id, sealed FROM reactions
               WHERE message_id IN (SELECT value FROM json_each(?)) AND user_id = ?
               ORDER BY rowid`;
  const values = [JSON.stringify(messageIds), userId];
  const rows = queryAll<{ id: string; sealed: Uint8Array }>(database, sql, ...values);
  const found = new Map<string, string[]>();
  for (const { id, sealed } of rows) found.getOrInsert(id, []).push(encodeBytes(sealed));
  return found;
}

export function saveReaction(database: Database, reaction: StoredReaction): void {
  execute(
    database,
    `INSERT INTO reactions (message_id, user_id, author_fingerprint, sealed) VALUES (?, ?, ?, ?)
     ON CONFLICT (message_id, author_fingerprint) DO UPDATE SET sealed = excluded.sealed`,
    reaction.messageId,
    reaction.userId,
    reaction.fingerprint,
    reaction.sealed
  );
}

export function deleteReaction(
  database: Database,
  { messageId, userId, fingerprint }: Omit<StoredReaction, 'sealed'>
): void {
  const sql =
    'DELETE FROM reactions WHERE message_id = ? AND user_id = ? AND author_fingerprint = ?';
  execute(database, sql, messageId, userId, fingerprint);
}
