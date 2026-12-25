import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';
import type { AttachmentFiles } from '../storage/attachment-files.ts';
import { day, hour } from '../security/durations.ts';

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

export function insertUpload(database: Database, { id, userId, size }: StoredAttachment): void {
  const sql = 'INSERT INTO uploads (id, user_id, size, created_at) VALUES (?, ?, ?, ?)';
  execute(database, sql, id, userId, size, Date.now());
}

export function findUpload(
  database: Database,
  userId: string,
  id: string
): StoredAttachment | undefined {
  const sql = 'SELECT id, user_id AS userId, size FROM uploads WHERE id = ? AND user_id = ?';
  return queryOne(database, sql, id, userId);
}

export function deleteUpload(database: Database, userId: string, id: string): void {
  execute(database, 'DELETE FROM uploads WHERE id = ? AND user_id = ?', id, userId);
}

/** Without a record, their files are removed as orphans. */
export function deleteOldUploads(database: Database): void {
  execute(database, 'DELETE FROM uploads WHERE created_at < ?', Date.now() - day);
}

export function usedStorage(database: Database, userId: string): number {
  const sql = `SELECT ifnull(sum(size), 0) AS total FROM (
                 SELECT size FROM attachments WHERE user_id = ?
                 UNION ALL SELECT size FROM uploads WHERE user_id = ?)`;
  return queryAll<{ total: number }>(database, sql, userId, userId)[0]?.total ?? 0;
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
    const isKnown = ownsAttachment(database, userId, id) || findUpload(database, userId, id);
    if (!isRecent && !isKnown) await files.delete(userId, id);
  }
}
