import type { ChatDetails, LiveMessage, MessageContent } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import type { IncomingMessage } from '../signal/gateway.ts';
import { inTransaction } from '../storage/database.ts';
import { receiveAttachment, type ReceivedAttachment } from './attachment-intake.ts';
import { insertAttachment } from './attachments.ts';
import { findChat, findChatIdByAddress, saveChat, type ChatUpdate } from './chats.ts';
import { insertMessage, isKnownMessage, toSealedMessage, type NewMessage } from './messages.ts';

/** Seals a message for its owner, stores it and shows it on the owner's open pages. */
export async function receiveMessage(
  context: AppContext,
  userId: string,
  incoming: IncomingMessage
): Promise<void> {
  const { database, liveUpdates } = context;
  const publicKey = findPublicKey(database, userId);
  if (!publicKey) return;
  const fingerprint = fingerprintMessage(context, userId, incoming);
  if (!isKnownMessage(database, userId, fingerprint)) {
    const attachments = await receiveAttachments(context, userId, incoming);
    const chat = describeChat(context, userId, publicKey, incoming);
    const message = describeMessage(chat, publicKey, incoming, attachments, fingerprint);
    liveUpdates.publish(userId, await storeOrCleanUp(context, chat, message, attachments));
  }
  // Only now, because until the message is stored this is the only copy.
  await deleteOriginals(context, incoming);
}

async function storeOrCleanUp(
  context: AppContext,
  chat: ChatUpdate,
  message: NewMessage,
  attachments: ReceivedAttachment[]
): Promise<LiveMessage> {
  try {
    return store(context, chat, message, attachments);
  } catch (error) {
    await deleteFiles(context, attachments);
    throw error;
  }
}

function fingerprintMessage(
  { masterKey }: AppContext,
  userId: string,
  { chat, author, sentAt }: IncomingMessage
): Uint8Array {
  const parts = [userId, chat.address, author?.address ?? '', sentAt];
  return masterKey.fingerprint('message', ...parts);
}

async function receiveAttachments(
  context: AppContext,
  userId: string,
  { attachments }: IncomingMessage
): Promise<ReceivedAttachment[]> {
  const received: ReceivedAttachment[] = [];
  // One by one, so memory use stays low and the storage limit is counted correctly.
  for (const attachment of attachments) {
    received.push(await receiveAttachment(context, userId, attachment));
  }
  return received;
}

function describeChat(
  { database, masterKey }: AppContext,
  userId: string,
  publicKey: Uint8Array,
  { chat, sentAt }: IncomingMessage
): ChatUpdate {
  const fingerprint = masterKey.fingerprint('chat', userId, chat.address);
  const id = findChatIdByAddress(database, userId, fingerprint) ?? createId();
  const details: ChatDetails = { chatId: id, ...chat };
  const sealed = sealForUser(publicKey, details);
  return { id, userId, fingerprint, sealed, lastMessageAt: sentAt };
}

function describeMessage(
  { id: chatId, userId }: ChatUpdate,
  publicKey: Uint8Array,
  { author, text, sentAt }: IncomingMessage,
  attachments: ReceivedAttachment[],
  fingerprint: Uint8Array
): NewMessage {
  const id = createId();
  const content: MessageContent = {
    chatId,
    messageId: id,
    ...(author && { authorName: author.name }),
    text,
    attachments: attachments.map((attachment) => attachment.content)
  };
  return { id, userId, chatId, fingerprint, sentAt, sealed: sealForUser(publicKey, content) };
}

function store(
  { database }: AppContext,
  chat: ChatUpdate,
  message: NewMessage,
  attachments: ReceivedAttachment[]
): LiveMessage {
  return inTransaction(database, () => {
    saveChat(database, chat);
    insertMessage(database, message);
    for (const { stored } of attachments) {
      if (stored) insertAttachment(database, message.id, stored);
    }
    const saved = findChat(database, chat.userId, chat.id);
    if (!saved) throw new Error('The chat was not stored');
    return { chat: saved, message: toSealedMessage(message) };
  });
}

async function deleteFiles(
  { attachmentFiles }: AppContext,
  attachments: ReceivedAttachment[]
): Promise<void> {
  for (const { stored } of attachments) {
    if (stored) await attachmentFiles.delete(stored.userId, stored.id);
  }
}

async function deleteOriginals({ signal }: AppContext, incoming: IncomingMessage): Promise<void> {
  for (const { id } of incoming.attachments) await signal.deleteAttachment(id);
}
