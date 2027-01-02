import type { MessagePage, SealedMessage } from '../../shared/messages.ts';
import { encodeBytes } from '../http/encoding.ts';
import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';
import { listReactions } from './reactions.ts';

interface MessageRow {
  id: string;
  chat_id: string;
  sent_at: number;
  sealed: Uint8Array;
  is_archived: number;
  expires_in: number | null;
  sealed_edit: Uint8Array | null;
  received_by: number | null;
  read_by: number;
}

export interface NewMessage {
  readonly id: string;
  readonly userId: string;
  readonly chatId: string;
  readonly fingerprint: Uint8Array;
  readonly sentAt: number;
  readonly sealed: Uint8Array;
  readonly expiresIn: number | null;
  readonly expiresAt: number | null;
}

/** Points just past the last message of a page. Two messages can share a timestamp. */
export interface PagePosition {
  readonly sentAt: number;
  readonly id: string;
}

export interface MessageFilter {
  /** Leave out for the messages of all chats together. */
  readonly chatId?: string;
  /** Leave out for messages in and out of the archive together. */
  readonly isArchived?: boolean;
}

/** Without either of them, a page starts at the newest message. */
export interface PageStart {
  /** Continues with older messages. */
  readonly before?: PagePosition | undefined;
  /** Continues with newer messages. */
  readonly after?: PagePosition | undefined;
}

export interface PageRequest extends MessageFilter, PageStart {
  readonly size: number;
}

const selectMessages = `
  SELECT id, chat_id, sent_at, sealed, is_archived, expires_in, sealed_edit,
         received_by, read_by
  FROM messages`;
const start: PagePosition = { sentAt: Number.MAX_SAFE_INTEGER, id: '' };

function toSealedMessages(
  database: Database,
  userId: string,
  rows: readonly MessageRow[]
): SealedMessage[] {
  const ids = rows.map(({ id }) => id);
  const reactions = listReactions(database, userId, ids);
  return rows.map((row) => ({
    id: row.id,
    chatId: row.chat_id,
    sentAt: row.sent_at,
    sealed: encodeBytes(row.sealed),
    edit: row.sealed_edit && encodeBytes(row.sealed_edit),
    isArchived: row.is_archived === 1,
    expiresIn: row.expires_in,
    reactions: reactions.get(row.id) ?? [],
    receipts: row.received_by === null ? null : { received: row.received_by, read: row.read_by }
  }));
}

/** Newest first, or oldest first when going on to newer messages. */
export function listMessages(
  database: Database,
  userId: string,
  { chatId, isArchived, before = start, after, size }: PageRequest
): MessagePage {
  const [from, comparison, order] = after ? [after, '>', 'ASC'] : [before, '<', 'DESC'];
  const inChat = chatId ? 'AND chat_id = ?' : '';
  const inArchive = isArchived === undefined ? '' : `AND is_archived = ${isArchived ? 1 : 0}`;
  const sql = `${selectMessages}
               WHERE user_id = ? AND (sent_at, id) ${comparison} (?, ?) ${inArchive} ${inChat}
               ORDER BY sent_at ${order}, id ${order} LIMIT ?`;
  const values = [userId, from.sentAt, from.id, ...(chatId ? [chatId] : []), size + 1];
  const rows = queryAll<MessageRow>(database, sql, ...values);
  const page = rows.slice(0, size);
  const last = page.at(-1);
  return {
    messages: toSealedMessages(database, userId, page),
    next: last && rows.length > size ? `${last.sent_at}.${last.id}` : null
  };
}

export function findMessage(
  database: Database,
  userId: string,
  id: string
): SealedMessage | undefined {
  const sql = `${selectMessages} WHERE id = ? AND user_id = ?`;
  const row = queryOne<MessageRow>(database, sql, id, userId);
  return row && toSealedMessages(database, userId, [row])[0];
}

export function findMessageId(
  database: Database,
  userId: string,
  fingerprint: Uint8Array
): string | undefined {
  const sql = `SELECT id FROM messages WHERE user_id = ? AND message_fingerprint = ?
               UNION ALL
               SELECT message_id FROM message_edits WHERE user_id = ? AND edit_fingerprint = ?`;
  const values = [userId, fingerprint, userId, fingerprint];
  return queryOne<{ id: string }>(database, sql, ...values)?.id;
}

/** Replaces an earlier edit. The fingerprint is that of the message at the time of the edit. */
export function saveEdit(
  database: Database,
  userId: string,
  id: string,
  { fingerprint, sealed }: Pick<NewMessage, 'fingerprint' | 'sealed'>
): void {
  setEdit(database, userId, id, sealed);
  saveEditTime(database, userId, id, fingerprint);
}

export function setEdit(database: Database, userId: string, id: string, sealed: Uint8Array): void {
  const sql = 'UPDATE messages SET sealed_edit = ? WHERE id = ? AND user_id = ?';
  execute(database, sql, sealed, id, userId);
}

export function saveEditTime(
  database: Database,
  userId: string,
  id: string,
  fingerprint: Uint8Array
): void {
  const sql = `INSERT OR IGNORE INTO message_edits (user_id, edit_fingerprint, message_id)
               VALUES (?, ?, ?)`;
  execute(database, sql, userId, fingerprint, id);
}

export function insertMessage(database: Database, message: NewMessage): void {
  execute(
    database,
    `INSERT INTO messages (id, user_id, chat_id, message_fingerprint, sent_at, sealed,
                           expires_in, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ...[message.id, message.userId, message.chatId],
    ...[message.fingerprint, message.sentAt, message.sealed],
    ...[message.expiresIn, message.expiresAt]
  );
}

/**
 * Starts the timers of disappearing messages up to where the chat has been read. Also
 * needed for a message that arrives late, in a part that was read before.
 */
export function startTimers(database: Database, userId: string, chatId: string): void {
  const sql = `UPDATE messages INDEXED BY messages_waiting
               SET expires_at = ? + expires_in * 1000
               WHERE user_id = ? AND chat_id = ? AND expires_in IS NOT NULL
                 AND expires_at IS NULL
                 AND sent_at <= (SELECT read_until FROM chats WHERE chats.id = chat_id)`;
  execute(database, sql, Date.now(), userId, chatId);
}

export function isUnread(database: Database, userId: string, id: string): boolean {
  const sql = `SELECT 1 FROM messages JOIN chats ON chats.id = chat_id
               WHERE messages.id = ? AND messages.user_id = ? AND sent_at > read_until`;
  return queryOne(database, sql, id, userId) !== undefined;
}
