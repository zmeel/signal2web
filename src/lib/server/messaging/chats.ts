import type { SealedChat } from '../../shared/messages.ts';
import { encodeBytes } from '../http/encoding.ts';
import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';

interface ChatRow {
  id: string;
  last_message_at: number;
  sealed: Uint8Array;
}

function toSealedChat({ id, last_message_at: lastMessageAt, sealed }: ChatRow): SealedChat {
  return { id, lastMessageAt, sealed: encodeBytes(sealed) };
}

export function listChats(database: Database, userId: string): SealedChat[] {
  const sql = `SELECT id, last_message_at, sealed FROM chats
               WHERE user_id = ? ORDER BY last_message_at DESC, id`;
  return queryAll<ChatRow>(database, sql, userId).map(toSealedChat);
}

export function findChat(database: Database, userId: string, id: string): SealedChat | undefined {
  const sql = 'SELECT id, last_message_at, sealed FROM chats WHERE id = ? AND user_id = ?';
  const row = queryOne<ChatRow>(database, sql, id, userId);
  return row && toSealedChat(row);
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
  readonly lastMessageAt: number;
}

/** Creates the chat, or refreshes its details, since names of contacts can change. */
export function saveChat(database: Database, chat: ChatUpdate): void {
  execute(
    database,
    `INSERT INTO chats (id, user_id, address_fingerprint, sealed, last_message_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, address_fingerprint) DO UPDATE SET
       sealed = excluded.sealed,
       last_message_at = max(last_message_at, excluded.last_message_at)`,
    chat.id,
    chat.userId,
    chat.fingerprint,
    chat.sealed,
    chat.lastMessageAt
  );
}
