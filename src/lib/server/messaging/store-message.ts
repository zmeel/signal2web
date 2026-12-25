import type { MessageContent } from '../../shared/messages.ts';
import { sealForUser } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import type { Database } from '../storage/database.ts';
import { insertAttachment, type StoredAttachment } from './attachments.ts';
import { markActive, markRead } from './chats.ts';
import { insertMessage, startTimers } from './messages.ts';

export interface MessageToStore {
  readonly userId: string;
  readonly chatId: string;
  readonly publicKey: Uint8Array;
  readonly fingerprint: Uint8Array;
  readonly sentAt: number;
  readonly content: Omit<MessageContent, 'chatId' | 'messageId'>;
  readonly files: readonly StoredAttachment[];
  /** In seconds. */
  readonly expiresIn: number | null;
}

/** Call this inside a transaction, so a message never exists without its attachments. */
export function storeMessage(database: Database, message: MessageToStore): string {
  const { userId, chatId, publicKey, fingerprint, sentAt, files, expiresIn } = message;
  const id = createId();
  const content: MessageContent = { ...message.content, chatId, messageId: id };
  const sealed = sealForUser(publicKey, content);
  // The timer of a sent message runs at once; that of a received one starts with reading.
  const expiresAt = expiresIn && !content.author ? sentAt + expiresIn * 1000 : null;
  const timer = { expiresIn, expiresAt };
  insertMessage(database, { id, userId, chatId, fingerprint, sentAt, sealed, ...timer });
  for (const file of files) insertAttachment(database, id, file);
  markActive(database, userId, chatId, sentAt);
  // Whoever answers has read what came before, on whichever device that was.
  if (!content.author) markRead(database, userId, chatId, sentAt);
  else if (expiresIn) startTimers(database, userId, chatId);
  return id;
}
