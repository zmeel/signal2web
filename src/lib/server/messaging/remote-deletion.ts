import { remoteDeletionPeriod, type MessageContent, type Person } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { RequestError } from '../request-error.ts';
import { sealForUser } from '../security/sealing.ts';
import type { IncomingDeletion } from '../signal/gateway.ts';
import { execute, type Database } from '../storage/database.ts';
import { messageFingerprint } from './fingerprints.ts';
import { findMessage, findMessageId } from './messages.ts';
import { requireOwnChat, sendToChat } from './outgoing.ts';
import { publish } from './publish.ts';
import { removeWithFiles } from './removal.ts';

/**
 * Honours a deletion by the author of a message. The author is part of how the message
 * is found, so nobody can delete the message of somebody else.
 */
export async function receiveDeletion(
  context: AppContext,
  userId: string,
  { chatAddress, author, sentAt }: IncomingDeletion
): Promise<void> {
  const target = { author: author?.address, sentAt };
  const fingerprint = messageFingerprint(context, userId, chatAddress, target);
  const messageId = findMessageId(context.database, userId, fingerprint);
  if (messageId) await replaceByNote(context, userId, messageId, author);
}

export async function deleteForEveryone(
  context: AppContext,
  userId: string,
  chatId: string,
  { address, sentAt }: { address: string; sentAt: number }
): Promise<void> {
  requireOwnChat(context, userId, chatId, address);
  const target = { author: undefined, sentAt };
  const fingerprint = messageFingerprint(context, userId, address, target);
  const messageId = findMessageId(context.database, userId, fingerprint);
  if (!messageId) throw new RequestError('not_found');
  if (sentAt < Date.now() - remoteDeletionPeriod) throw new RequestError('too_late');
  await sendToChat(context, userId, { id: chatId, address }, (accountId) =>
    context.signal.deleteForEveryone(accountId, address, sentAt)
  );
  await replaceByNote(context, userId, messageId, undefined);
}

/** Keeps only the fact that there was a message, so the conversation stays logical. */
async function replaceByNote(
  context: AppContext,
  userId: string,
  messageId: string,
  author: Person | undefined
): Promise<void> {
  const publicKey = findPublicKey(context.database, userId);
  const message = findMessage(context.database, userId, messageId);
  if (!publicKey || !message) return;
  const { chatId } = message;
  const note = { chatId, messageId, ...(author && { author }), text: '', attachments: [] };
  const sealed = sealForUser(publicKey, { ...note, isDeleted: true } satisfies MessageContent);
  await removeWithFiles(context, userId, 'message_id = ?', messageId, () =>
    replaceContent(context.database, userId, messageId, sealed)
  );
  publish(context, userId, { chats: [chatId], messages: [messageId] });
}

function replaceContent(
  database: Database,
  userId: string,
  messageId: string,
  sealed: Uint8Array
): void {
  for (const table of ['attachments', 'reactions', 'receipts']) {
    const sql = `DELETE FROM ${table} WHERE message_id = ? AND user_id = ?`;
    execute(database, sql, messageId, userId);
  }
  const sql = `UPDATE messages SET sealed = ?, sealed_edit = NULL, received_by = NULL, read_by = 0
               WHERE id = ? AND user_id = ?`;
  execute(database, sql, sealed, messageId, userId);
}
