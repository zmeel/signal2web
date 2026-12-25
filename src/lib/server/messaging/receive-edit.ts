import type { EditContent } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import type { IncomingEdit } from '../signal/gateway.ts';
import { inTransaction } from '../storage/database.ts';
import { messageFingerprint } from './fingerprints.ts';
import { findMessage, findMessageId, saveEdit } from './messages.ts';
import { publish } from './publish.ts';

/** The author is part of how the message is found, so only they can change it. */
export function receiveEdit(
  context: AppContext,
  userId: string,
  { chatAddress, target, editedAt, text }: IncomingEdit
): void {
  const { database } = context;
  const fingerprintAt = (sentAt: number) =>
    messageFingerprint(context, userId, chatAddress, { ...target, sentAt });
  const messageId = findMessageId(database, userId, fingerprintAt(target.sentAt));
  const publicKey = findPublicKey(database, userId);
  if (!messageId || !publicKey) return;
  const sealed = sealForUser(publicKey, { messageId, text } satisfies EditContent);
  const fingerprint = fingerprintAt(editedAt);
  inTransaction(database, () => saveEdit(database, userId, messageId, { fingerprint, sealed }));
  const chatId = findMessage(database, userId, messageId)?.chatId;
  publish(context, userId, { chats: chatId ? [chatId] : [], messages: [messageId] });
}
