import type { SealedWhatsAppChat, WhatsAppChatUpdate } from '../../shared/whatsapp.ts';
import type { AppContext } from '../app-context.ts';
import { decodeBytes, encodeBytes } from '../http/encoding.ts';
import { storeEncrypted } from '../messaging/encrypt-to-disk.ts';
import { RequestError } from '../request-error.ts';
import { hour } from '../security/durations.ts';
import { createId } from '../security/tokens.ts';
import { execute, inTransaction, queryAll, queryOne, type Database } from '../storage/database.ts';

/**
 * Keeps chats from WhatsApp for users. The browser encrypts everything, so the server
 * knows only how many there are, and how large. They do not need a Signal account.
 */
export function listWhatsAppChats(database: Database, userId: string): SealedWhatsAppChat[] {
  const sql = `SELECT id, sealed, (
                 SELECT ifnull(sum(size), 0) FROM whatsapp_files AS files
                 WHERE files.user_id = chats.user_id AND files.chat_id = chats.id
               ) AS size
               FROM whatsapp_chats AS chats WHERE user_id = ? AND sealed IS NOT NULL`;
  const rows = queryAll<{ id: string; sealed: Uint8Array; size: number }>(database, sql, userId);
  return rows.map(({ id, sealed, size }) => ({ id, sealed: encodeBytes(sealed), size }));
}

/** Nobody sees the chat until it is complete, which is when its details are saved. */
export function startWhatsAppChat(database: Database, userId: string): string {
  const id = createId();
  const sql = 'INSERT INTO whatsapp_chats (id, user_id, touched_at) VALUES (?, ?, ?)';
  execute(database, sql, id, userId, Date.now());
  return id;
}

/** Also tells that the browser is still busy. */
function requireUnfinished(database: Database, userId: string, chatId: string): void {
  const sql = `UPDATE whatsapp_chats SET touched_at = ?
               WHERE id = ? AND user_id = ? AND sealed IS NULL`;
  if (execute(database, sql, Date.now(), chatId, userId) === 0) throw new RequestError('not_found');
}

/** Returns the ID of the file. */
export async function addWhatsAppFile(
  context: AppContext,
  userId: string,
  chatId: string,
  source: AsyncIterable<Uint8Array>
): Promise<string> {
  const { database, whatsappFiles } = context;
  requireUnfinished(database, userId, chatId);
  const { id, size } = await storeEncrypted(context, userId, source, whatsappFiles);
  // If the chat was deleted in the meantime, this fails and housekeeping removes the file.
  inTransaction(database, () => {
    requireUnfinished(database, userId, chatId);
    const sql = 'INSERT INTO whatsapp_files (id, user_id, chat_id, size) VALUES (?, ?, ?, ?)';
    execute(database, sql, id, userId, chatId, size);
  });
  return id;
}

/** Completes a chat. The one that it replaces disappears at the same moment. */
export async function saveWhatsAppChat(
  context: AppContext,
  userId: string,
  chatId: string,
  { sealed, replaces }: WhatsAppChatUpdate
): Promise<void> {
  const { database } = context;
  const replaced = inTransaction(database, () => {
    // Also works a second time, because the browser asks again when an answer gets lost.
    const sql = 'UPDATE whatsapp_chats SET sealed = ? WHERE id = ? AND user_id = ?';
    const isFound = execute(database, sql, decodeBytes(sealed), chatId, userId) > 0;
    if (!isFound) throw new RequestError('not_found');
    return replaces && replaces !== chatId ? removeRecords(database, userId, replaces) : [];
  });
  await removeFiles(context, userId, replaced);
}

/** Permanently deletes a chat, whether it was complete or not. */
export async function deleteWhatsAppChat(
  context: AppContext,
  userId: string,
  chatId: string
): Promise<void> {
  const { database } = context;
  const files = inTransaction(database, () => removeRecords(database, userId, chatId));
  await removeFiles(context, userId, files);
}

/** Returns the IDs of the files that no longer belong to anything. */
function removeRecords(database: Database, userId: string, chatId: string): string[] {
  const sql = 'SELECT id FROM whatsapp_files WHERE user_id = ? AND chat_id = ?';
  const files = queryAll<{ id: string }>(database, sql, userId, chatId);
  execute(database, 'DELETE FROM whatsapp_chats WHERE id = ? AND user_id = ?', chatId, userId);
  return files.map(({ id }) => id);
}

async function removeFiles(
  { database, whatsappFiles }: AppContext,
  userId: string,
  ids: readonly string[]
): Promise<void> {
  // Without this, a copy of the deleted details would remain in SQLite's journal.
  database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  for (const id of ids) await whatsappFiles.delete(userId, id);
}

export function ownsWhatsAppFile(database: Database, userId: string, id: string): boolean {
  const sql = 'SELECT 1 FROM whatsapp_files WHERE id = ? AND user_id = ?';
  return queryOne(database, sql, id, userId) !== undefined;
}

/** Only the records; the caller removes the files. */
export function deleteAllWhatsAppChats(database: Database, userId: string): void {
  execute(database, 'DELETE FROM whatsapp_chats WHERE user_id = ?', userId);
}

/** Left behind when somebody closes the page halfway. Their files are removed as orphans. */
export function deleteUnfinishedWhatsAppChats(database: Database): void {
  const sql = 'DELETE FROM whatsapp_chats WHERE sealed IS NULL AND touched_at < ?';
  execute(database, sql, Date.now() - 3 * hour);
}

export function deleteOrphanedWhatsAppFiles(context: AppContext): Promise<void> {
  const { database, whatsappFiles } = context;
  return whatsappFiles.deleteUnknown((userId, id) => ownsWhatsAppFile(database, userId, id));
}
