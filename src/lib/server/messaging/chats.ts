import type { SealedChat } from '../../shared/messages.ts';
import { encodeBytes } from '../http/encoding.ts';
import { RequestError } from '../request-error.ts';
import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';
import { listMessages, startTimers } from './messages.ts';

interface ChatRow {
  id: string;
  user_id: string;
  last_message_at: number;
  sealed: Uint8Array;
  unread: number;
  is_archived: number;
  is_pinned: number;
  expires_in: number | null;
  has_new_identity: number;
}

const selectChats = `
  SELECT id, user_id, last_message_at, sealed, is_archived, is_pinned, expires_in,
    has_new_identity, (
    SELECT count(*) FROM messages
    WHERE messages.chat_id = chats.id AND messages.user_id = chats.user_id
      AND messages.sent_at > chats.read_until AND messages.is_archived = 0
  ) AS unread
  FROM chats`;

function toSealedChat(database: Database, row: ChatRow): SealedChat {
  const { id, user_id: userId, last_message_at: lastMessageAt, unread } = row;
  const newest = { chatId: id, isArchived: false, size: 1 };
  const [latest = null] = listMessages(database, userId, newest).messages;
  const sealed = encodeBytes(row.sealed);
  const details = { id, lastMessageAt, unread, sealed, latest, expiresIn: row.expires_in };
  const hasNewIdentity = row.has_new_identity === 1;
  const place = { isArchived: row.is_archived === 1, isPinned: row.is_pinned === 1 };
  return { ...details, ...place, hasNewIdentity };
}

export function listChats(database: Database, userId: string): SealedChat[] {
  const sql = `${selectChats} WHERE user_id = ? ORDER BY is_pinned DESC, last_message_at DESC, id`;
  return queryAll<ChatRow>(database, sql, userId).map((row) => toSealedChat(database, row));
}

/** Skips chats that no longer exist, and those of others. */
export function findChats(
  database: Database,
  userId: string,
  ids: readonly string[]
): SealedChat[] {
  const sql = `${selectChats} WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))`;
  const rows = queryAll<ChatRow>(database, sql, userId, JSON.stringify(ids));
  return rows.map((row) => toSealedChat(database, row));
}

/** Answers "not found" for chats of others too, so their IDs cannot be tested. */
export function requireChat(database: Database, userId: string, id: string): SealedChat {
  const sql = `${selectChats} WHERE id = ? AND user_id = ?`;
  const row = queryOne<ChatRow>(database, sql, id, userId);
  if (!row) throw new RequestError('not_found');
  return toSealedChat(database, row);
}

export function findChatIdByAddress(
  database: Database,
  userId: string,
  fingerprint: Uint8Array
): string | undefined {
  const sql = 'SELECT id FROM chats WHERE user_id = ? AND address_fingerprint = ?';
  return queryOne<{ id: string }>(database, sql, userId, fingerprint)?.id;
}

export interface ChatUpdate {
  readonly id: string;
  readonly userId: string;
  readonly fingerprint: Uint8Array;
  readonly sealed: Uint8Array;
}

/** Creates the chat, or refreshes its details, since names of contacts can change. */
export function saveChat(database: Database, chat: ChatUpdate): void {
  execute(
    database,
    `INSERT INTO chats (id, user_id, address_fingerprint, sealed, last_message_at)
     VALUES (?, ?, ?, ?, 0)
     ON CONFLICT (user_id, address_fingerprint) DO UPDATE SET sealed = excluded.sealed`,
    chat.id,
    chat.userId,
    chat.fingerprint,
    chat.sealed
  );
}

/** A chat with a new message returns from the archive, as in Signal. */
export function markActive(database: Database, userId: string, id: string, at: number): void {
  const sql = `UPDATE chats SET last_message_at = max(last_message_at, ?), is_archived = 0
               WHERE id = ? AND user_id = ?`;
  execute(database, sql, at, id, userId);
}

/** Never moves back, so a slow request cannot make messages unread again. */
export function markRead(database: Database, userId: string, id: string, until: number): void {
  const sql = 'UPDATE chats SET read_until = max(read_until, ?) WHERE id = ? AND user_id = ?';
  execute(database, sql, until, id, userId);
  startTimers(database, userId, id);
}

export function setTimer(
  database: Database,
  userId: string,
  id: string,
  expiresIn: number | undefined
): void {
  const sql = 'UPDATE chats SET expires_in = ? WHERE id = ? AND user_id = ?';
  execute(database, sql, expiresIn || null, id, userId);
}

export function setNewIdentity(
  database: Database,
  userId: string,
  id: string,
  hasNewIdentity: boolean
): void {
  const sql = 'UPDATE chats SET has_new_identity = ? WHERE id = ? AND user_id = ?';
  execute(database, sql, hasNewIdentity ? 1 : 0, id, userId);
}
