import type { SealedChat } from '../../shared/messages.ts';
import { encodeBytes } from '../http/encoding.ts';
import { RequestError } from '../request-error.ts';
import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';
import { listMessages } from './messages.ts';

interface ChatRow {
  id: string;
  user_id: string;
  last_message_at: number;
  sealed: Uint8Array;
  unread: number;
}

const selectChats = `
  SELECT id, user_id, last_message_at, sealed, (
    SELECT count(*) FROM messages
    WHERE messages.chat_id = chats.id AND messages.sent_at > chats.read_until
  ) AS unread
  FROM chats`;

function toSealedChat(database: Database, row: ChatRow): SealedChat {
  const { id, user_id: userId, last_message_at: lastMessageAt, sealed, unread } = row;
  const [latest = null] = listMessages(database, userId, { chatId: id, size: 1 }).messages;
  return { id, lastMessageAt, unread, sealed: encodeBytes(sealed), latest };
}

export function listChats(database: Database, userId: string): SealedChat[] {
  const sql = `${selectChats} WHERE user_id = ? ORDER BY last_message_at DESC, id`;
  return queryAll<ChatRow>(database, sql, userId).map((row) => toSealedChat(database, row));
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

export function markActive(database: Database, userId: string, id: string, at: number): void {
  const sql = `UPDATE chats SET last_message_at = max(last_message_at, ?)
               WHERE id = ? AND user_id = ?`;
  execute(database, sql, at, id, userId);
}

/** Never moves back, so a slow request cannot make messages unread again. */
export function markRead(database: Database, userId: string, id: string, until: number): void {
  const sql = 'UPDATE chats SET read_until = max(read_until, ?) WHERE id = ? AND user_id = ?';
  execute(database, sql, until, id, userId);
}
