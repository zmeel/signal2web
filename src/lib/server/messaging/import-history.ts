import type { ChatToImport, MessageLookup, MessageToImport } from '../../shared/history-import.ts';
import type { MessageReference } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { RequestError } from '../request-error.ts';
import { decodeBytes } from '../http/encoding.ts';
import { execute, inTransaction, queryOne, type Database } from '../storage/database.ts';
import { deleteUpload, findUpload, insertAttachment } from './attachments.ts';
import { findChatIdByAddress, markRead, saveChat } from './chats.ts';
import { chatFingerprint, messageFingerprint, reactionFingerprint } from './fingerprints.ts';
import { findMessageId, insertMessage, saveEditTime, setEdit } from './messages.ts';
import { requireOwnChat } from './outgoing.ts';
import { publish } from './publish.ts';
import { saveReaction } from './reactions.ts';
import { findSignalAccount } from './signal-accounts.ts';

/**
 * Stores older messages that the browser has sealed. The server never sees their content.
 * It learns only the address of the chat, and who wrote when, to recognise duplicates.
 */
export interface ImportTarget {
  readonly userId: string;
  readonly chatId: string;
  readonly address: string;
}

/** Returns the ID of the chat, which is another one if the chat existed already. */
export function importChat(
  context: AppContext,
  userId: string,
  { address, id, sealed, isArchived }: ChatToImport
): string {
  const { database, masterKey } = context;
  if (!findSignalAccount(database, masterKey, userId)) throw new RequestError('not_linked');
  const fingerprint = chatFingerprint(context, userId, address);
  const known = findChatIdByAddress(database, userId, fingerprint);
  if (known) return known;
  inTransaction(database, () => {
    saveChat(database, { id, userId, fingerprint, sealed: decodeBytes(sealed) });
    const sql = 'UPDATE chats SET is_archived = ? WHERE id = ? AND user_id = ?';
    execute(database, sql, isArchived ? 1 : 0, id, userId);
  });
  return id;
}

/** Returns the IDs of the messages that are stored, and null for the others. */
export function findImported(
  context: AppContext,
  userId: string,
  chatId: string,
  { address, messages }: MessageLookup
): (string | null)[] {
  requireOwnChat(context, userId, chatId, address);
  return messages.map((message) => find(context, { userId, chatId, address }, message) ?? null);
}

/** Skips what is stored already, so an interrupted import can simply be repeated. */
export function importMessages(
  context: AppContext,
  target: ImportTarget,
  messages: readonly MessageToImport[]
): number {
  const { database } = context;
  const { userId, chatId, address } = target;
  requireOwnChat(context, userId, chatId, address);
  const stored = inTransaction(database, () => {
    const firstUnread = findFirstUnread(database, chatId);
    const added = messages.filter((message) => addMessage(context, target, message));
    markAsHistory(database, target, added, firstUnread);
    return added.length;
  });
  if (stored > 0) publish(context, userId, { chats: [chatId] });
  return stored;
}

function fingerprintOf(
  context: AppContext,
  { userId, address }: ImportTarget,
  { author, sentAt }: MessageReference
): Uint8Array {
  return messageFingerprint(context, userId, address, { author: author ?? undefined, sentAt });
}

function find(
  context: AppContext,
  target: ImportTarget,
  message: MessageReference
): string | undefined {
  return findMessageId(context.database, target.userId, fingerprintOf(context, target, message));
}

function addMessage(context: AppContext, target: ImportTarget, message: MessageToImport): boolean {
  if (find(context, target, message)) return false;
  const { database } = context;
  const { userId, chatId } = target;
  const { id, sentAt } = message;
  const fingerprint = fingerprintOf(context, target, message);
  const sealed = decodeBytes(message.sealed);
  // An export contains no disappearing messages, so there is no timer.
  const timer = { expiresIn: null, expiresAt: null };
  insertMessage(database, { id, userId, chatId, fingerprint, sentAt, sealed, ...timer });
  addEdit(context, target, message);
  for (const { author, sealed: reaction } of message.reactions) {
    const by = reactionFingerprint(context, id, author ?? undefined);
    const record = { messageId: id, userId, fingerprint: by, sealed: decodeBytes(reaction) };
    saveReaction(database, record);
  }
  for (const file of message.files) attachUpload(database, userId, id, file);
  return true;
}

function addEdit(context: AppContext, target: ImportTarget, message: MessageToImport): void {
  const { id, author, edit } = message;
  if (!edit) return;
  setEdit(context.database, target.userId, id, decodeBytes(edit.sealed));
  for (const sentAt of edit.editedAt) {
    const fingerprint = fingerprintOf(context, target, { author, sentAt });
    saveEditTime(context.database, target.userId, id, fingerprint);
  }
}

export function attachUpload(
  database: Database,
  userId: string,
  messageId: string,
  id: string
): void {
  const upload = findUpload(database, userId, id);
  if (!upload) throw new RequestError('not_found');
  deleteUpload(database, userId, id);
  insertAttachment(database, messageId, upload);
}

function findFirstUnread(database: Database, chatId: string): number | undefined {
  const sql = `SELECT min(sent_at) AS first FROM messages JOIN chats
                 ON chats.id = chat_id AND chats.user_id = messages.user_id
               WHERE chats.id = ? AND sent_at > read_until`;
  return queryOne<{ first: number | null }>(database, sql, chatId)?.first ?? undefined;
}

/** Old messages count as read, without hiding that newer ones are still unread. */
function markAsHistory(
  database: Database,
  { userId, chatId }: ImportTarget,
  added: readonly MessageToImport[],
  firstUnread = Infinity
): void {
  if (added.length === 0) return;
  const newest = Math.max(...added.map(({ sentAt }) => sentAt));
  // Unlike a new message, an old one does not bring the chat back from the archive.
  const sql = `UPDATE chats SET last_message_at = max(last_message_at, ?)
               WHERE id = ? AND user_id = ?`;
  execute(database, sql, newest, chatId, userId);
  markRead(database, userId, chatId, Math.min(newest, firstUnread - 1));
}
