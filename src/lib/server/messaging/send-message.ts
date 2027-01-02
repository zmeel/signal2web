import { encryptedSize, maximumFileSize } from '../../shared/attachment-format.ts';
import type { MessageContent, OutgoingAttachment, OutgoingMessage } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { RequestError } from '../request-error.ts';
import { decryptFile } from '../security/sealing.ts';
import type { MessageToSend } from '../signal/gateway.ts';
import { inTransaction } from '../storage/database.ts';
import { deleteUpload, findUpload, type StoredAttachment } from './attachments.ts';
import { messageFingerprint } from './fingerprints.ts';
import { findMessageId } from './messages.ts';
import { requireOwnChat, sendToChat } from './outgoing.ts';
import { publish } from './publish.ts';
import { startReceipts } from './receive-receipt.ts';
import { storeMessage, type MessageToStore } from './store-message.ts';

/** Sends a message through Signal, and then stores it like any other message. */
export async function sendMessage(
  context: AppContext,
  userId: string,
  chatId: string,
  draft: OutgoingMessage
): Promise<void> {
  const { expiresIn } = requireOwnChat(context, userId, chatId, draft.address);
  const publicKey = findPublicKey(context.database, userId);
  if (!publicKey) throw new RequestError('not_found');
  // Everything that can be refused is checked before anything is sent.
  const files = draft.attachments.map(({ id }) => requireUpload(context, userId, id));
  requireReasonableSize(files);
  const content = describeContent(context, userId, draft);
  const message = await prepare(context, userId, draft);
  const send = (accountId: string) => context.signal.send(accountId, message);
  const sentAt = await sendToChat(context, userId, { id: chatId, address: draft.address }, send);
  const target = { author: undefined, sentAt };
  const fingerprint = messageFingerprint(context, userId, draft.address, target);
  const identity = { userId, chatId, publicKey, fingerprint };
  store(context, draft, { ...identity, sentAt, content, files, expiresIn });
}

function store(context: AppContext, chat: { address: string }, message: MessageToStore): void {
  const { userId, chatId, files, sentAt } = message;
  const { database } = context;
  const messageId = inTransaction(database, () => {
    for (const { id } of files) deleteUpload(database, userId, id);
    const id = storeMessage(database, message);
    startReceipts(context, userId, id, { chat, sentAt });
    return id;
  });
  publish(context, userId, { chats: [chatId], messages: [messageId] });
}

/** The Signal service holds a whole message in memory, so the limit goes for all files together. */
function requireReasonableSize(files: readonly StoredAttachment[]): void {
  const total = files.reduce((sum, { size }) => sum + size, 0);
  if (total > encryptedSize(maximumFileSize)) throw new RequestError('too_large');
}

function requireUpload({ database }: AppContext, userId: string, id: string): StoredAttachment {
  const upload = findUpload(database, userId, id);
  if (!upload) throw new RequestError('not_found');
  return upload;
}

function describeContent(
  context: AppContext,
  userId: string,
  { address, text, quote, attachments }: OutgoingMessage
): Omit<MessageContent, 'chatId' | 'messageId'> {
  const files = attachments.map(({ id, key, name, contentType, size }) => {
    return { name, contentType, size, stored: { id, key } };
  });
  if (!quote) return { text, attachments: files };
  const { author, name, sentAt } = quote;
  const target = { author: author ?? undefined, sentAt };
  const fingerprint = messageFingerprint(context, userId, address, target);
  const messageId = findMessageId(context.database, userId, fingerprint);
  if (!messageId) throw new RequestError('not_found');
  const person = author === null ? {} : { author: { address: author, name } };
  return { text, attachments: files, quote: { ...person, text: quote.text, sentAt, messageId } };
}

async function prepare(
  context: AppContext,
  userId: string,
  { address, text, quote, attachments }: OutgoingMessage
): Promise<MessageToSend> {
  const target = quote && { author: quote.author ?? undefined, sentAt: quote.sentAt };
  return {
    chatAddress: address,
    text,
    quote: quote && target ? { ...target, text: quote.text } : undefined,
    attachments: await Promise.all(attachments.map((one) => openUpload(context, userId, one)))
  };
}

async function openUpload(
  { attachmentFiles }: AppContext,
  userId: string,
  { id, key, name, contentType }: OutgoingAttachment
) {
  const encrypted = await attachmentFiles.openEncrypted(userId, id);
  const content = decryptFile(encrypted, Buffer.from(key, 'base64url'));
  return { name, contentType, content };
}
