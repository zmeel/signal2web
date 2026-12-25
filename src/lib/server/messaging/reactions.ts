import { encodeBytes } from '../http/encoding.ts';
import { execute, queryAll, type Database } from '../storage/database.ts';

export interface StoredReaction {
  readonly messageId: string;
  readonly userId: string;
  readonly fingerprint: Uint8Array;
  readonly sealed: Uint8Array;
}

export function listReactions(database: Database, userId: string, messageId: string): string[] {
  const sql = `SELECT sealed FROM reactions WHERE message_id = ? AND user_id = ? ORDER BY rowid`;
  const rows = queryAll<{ sealed: Uint8Array }>(database, sql, messageId, userId);
  return rows.map(({ sealed }) => encodeBytes(sealed));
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
