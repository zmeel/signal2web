import { execute, queryOne, type Database } from '../storage/database.ts';
import type { AttachmentFiles } from '../storage/attachment-files.ts';
import { hour } from '../security/durations.ts';

export interface StoredAttachment {
  readonly id: string;
  readonly userId: string;
  readonly size: number;
}

export function insertAttachment(
  database: Database,
  messageId: string,
  { id, userId, size }: StoredAttachment
): void {
  const sql = 'INSERT INTO attachments (id, user_id, message_id, size) VALUES (?, ?, ?, ?)';
  execute(database, sql, id, userId, messageId, size);
}

export function ownsAttachment(database: Database, userId: string, id: string): boolean {
  const sql = 'SELECT 1 FROM attachments WHERE id = ? AND user_id = ?';
  return queryOne(database, sql, id, userId) !== undefined;
}

export function usedStorage(database: Database, userId: string): number {
  const sql = 'SELECT ifnull(sum(size), 0) AS total FROM attachments WHERE user_id = ?';
  return queryOne<{ total: number }>(database, sql, userId)?.total ?? 0;
}

/**
 * Removes files without a record. They can remain if the app stops halfway through
 * storing or deleting. Recent files are skipped, because their record may be coming.
 */
export async function deleteOrphanedFiles(
  database: Database,
  files: AttachmentFiles
): Promise<void> {
  for (const { userId, id, createdAt } of await files.list()) {
    const isRecent = createdAt > Date.now() - hour;
    if (!isRecent && !ownsAttachment(database, userId, id)) await files.delete(userId, id);
  }
}
