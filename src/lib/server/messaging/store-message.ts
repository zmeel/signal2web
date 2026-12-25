import type { LiveUpdate, MessageContent } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import type { Database } from '../storage/database.ts';
import { insertAttachment, type StoredAttachment } from './attachments.ts';
import { markActive, markRead, requireChat } from './chats.ts';
import { findMessage, insertMessage } from './messages.ts';

export interface MessageToStore {
  readonly userId: string;
  readonly chatId: string;
  readonly publicKey: Uint8Array;
  readonly fingerprint: Uint8Array;
  readonly sentAt: number;
  readonly content: Omit<MessageContent, 'chatId' | 'messageId'>;
  readonly files: readonly StoredAttachment[];
}

/** Call this inside a transaction, so a message never exists without its attachments. */
export function storeMessage(database: Database, message: MessageToStore): string {
  const { userId, chatId, publicKey, fingerprint, sentAt, files } = message;
  const id = createId();
  const content: MessageContent = { ...message.content, chatId, messageId: id };
  const sealed = sealForUser(publicKey, content);
  insertMessage(database, { id, userId, chatId, fingerprint, sentAt, sealed });
  for (const file of files) insertAttachment(database, id, file);
  markActive(database, userId, chatId, sentAt);
  // Whoever answers has read what came before, on whichever device that was.
  if (!content.author) markRead(database, userId, chatId, sentAt);
  return id;
}

/** Shows the current state of a chat, and of one message in it, on the user's open pages. */
export function publishChange(
  { database, liveUpdates }: AppContext,
  userId: string,
  chatId: string,
  messageId?: string
): void {
  const chat = requireChat(database, userId, chatId);
  const message = messageId ? findMessage(database, userId, messageId) : undefined;
  const update: LiveUpdate = message ? { chat, message } : { chat };
  liveUpdates.publish(userId, update);
}
