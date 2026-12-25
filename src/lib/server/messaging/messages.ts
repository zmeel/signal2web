import type { MessagePage, SealedMessage } from '../../shared/messages.ts';
import { encodeBytes } from '../http/encoding.ts';
import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';

const pageSize = 50;

interface MessageRow {
  id: string;
  chat_id: string;
  sent_at: number;
  sealed: Uint8Array;
}

export interface NewMessage {
  readonly id: string;
  readonly userId: string;
  readonly chatId: string;
  readonly fingerprint: Uint8Array;
  readonly sentAt: number;
  readonly sealed: Uint8Array;
}

export function toSealedMessage(
  message: Omit<NewMessage, 'userId' | 'fingerprint'>
): SealedMessage {
  const { id, chatId, sentAt, sealed } = message;
  return { id, chatId, sentAt, sealed: encodeBytes(sealed) };
}

/** Points just past the last message of a page. Two messages can share a timestamp. */
export interface PagePosition {
  readonly sentAt: number;
  readonly id: string;
}

const start: PagePosition = { sentAt: Number.MAX_SAFE_INTEGER, id: '' };

/** Newest first. */
export function listMessages(
  database: Database,
  userId: string,
  chatId: string,
  { sentAt, id }: PagePosition = start
): MessagePage {
  const sql = `SELECT id, chat_id, sent_at, sealed FROM messages
               WHERE chat_id = ? AND user_id = ? AND (sent_at, id) < (?, ?)
               ORDER BY sent_at DESC, id DESC LIMIT ?`;
  const values = [chatId, userId, sentAt, id, pageSize + 1];
  const rows = queryAll<MessageRow>(database, sql, ...values);
  const page = rows.slice(0, pageSize);
  const last = page.at(-1);
  return {
    messages: page.map((row) =>
      toSealedMessage({ ...row, chatId: row.chat_id, sentAt: row.sent_at })
    ),
    older: last && rows.length > pageSize ? `${last.sent_at}.${last.id}` : null
  };
}

export function isKnownMessage(
  database: Database,
  userId: string,
  fingerprint: Uint8Array
): boolean {
  const sql = 'SELECT 1 FROM messages WHERE user_id = ? AND message_fingerprint = ?';
  return queryOne(database, sql, userId, fingerprint) !== undefined;
}

export function insertMessage(database: Database, message: NewMessage): void {
  execute(
    database,
    `INSERT INTO messages (id, user_id, chat_id, message_fingerprint, sent_at, sealed)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ...[message.id, message.userId, message.chatId],
    ...[message.fingerprint, message.sentAt, message.sealed]
  );
}
