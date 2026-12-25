import type { ChatDetails, MessageContent, Quote } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import type { IncomingMessage } from '../signal/gateway.ts';
import { inTransaction } from '../storage/database.ts';
import {
  discardAttachments,
  receiveAttachments,
  type ReceivedAttachment
} from './attachment-intake.ts';
import { findChatIdByAddress, saveChat, setTimer } from './chats.ts';
import { chatFingerprint, messageFingerprint } from './fingerprints.ts';
import { findMessageId } from './messages.ts';
import { publish } from './publish.ts';
import { storeMessage } from './store-message.ts';

/** Who receives a message, and with which key it has to be sealed. */
interface Recipient {
  readonly userId: string;
  readonly publicKey: Uint8Array;
}

/** Seals a message for its owner, stores it and shows it on the owner's open pages. */
export async function receiveMessage(
  context: AppContext,
  userId: string,
  incoming: IncomingMessage
): Promise<void> {
  const publicKey = findPublicKey(context.database, userId);
  if (!publicKey) return;
  const fingerprint = fingerprintOf(context, userId, incoming);
  if (!findMessageId(context.database, userId, fingerprint)) {
    await storeIncoming(context, { userId, publicKey }, incoming);
  }
  // Only now, because until the message is stored this is the only copy.
  for (const { id } of incoming.attachments) await context.signal.deleteAttachment(id);
}

function fingerprintOf(
  context: AppContext,
  userId: string,
  { chat, author, sentAt }: Pick<IncomingMessage, 'chat' | 'author' | 'sentAt'>
): Uint8Array {
  return messageFingerprint(context, userId, chat.address, { author: author?.address, sentAt });
}

async function storeIncoming(
  context: AppContext,
  recipient: Recipient,
  incoming: IncomingMessage
): Promise<void> {
  const { userId } = recipient;
  const attachments = await receiveAttachments(context, userId, incoming.attachments);
  try {
    const { chatId, messageId } = inTransaction(context.database, () =>
      saveChatAndMessage(context, recipient, incoming, attachments)
    );
    publish(context, userId, { chats: [chatId], messages: [messageId] });
  } catch (error) {
    await discardAttachments(context, attachments);
    throw error;
  }
}

function saveChatAndMessage(
  context: AppContext,
  { userId, publicKey }: Recipient,
  incoming: IncomingMessage,
  attachments: ReceivedAttachment[]
): { chatId: string; messageId: string } {
  const chatId = saveChatOf(context, { userId, publicKey }, incoming.chat);
  setTimer(context.database, userId, chatId, incoming.expiresIn);
  const messageId = storeMessage(context.database, {
    userId,
    chatId,
    publicKey,
    fingerprint: fingerprintOf(context, userId, incoming),
    sentAt: incoming.sentAt,
    content: describeContent(context, userId, incoming, attachments),
    files: attachments.flatMap(({ record }) => record ?? []),
    expiresIn: incoming.expiresIn || null
  });
  return { chatId, messageId };
}

function saveChatOf(
  context: AppContext,
  { userId, publicKey }: Recipient,
  chat: IncomingMessage['chat']
): string {
  const fingerprint = chatFingerprint(context, userId, chat.address);
  const id = findChatIdByAddress(context.database, userId, fingerprint) ?? createId();
  const details: ChatDetails = { ...chat, chatId: id };
  const sealed = sealForUser(publicKey, details);
  saveChat(context.database, { id, userId, fingerprint, sealed });
  return id;
}

function describeContent(
  context: AppContext,
  userId: string,
  { chat, author, text, quote }: IncomingMessage,
  attachments: ReceivedAttachment[]
): Omit<MessageContent, 'chatId' | 'messageId'> {
  const content = { text, attachments: attachments.map((attachment) => attachment.content) };
  return {
    ...content,
    ...(author && { author }),
    ...(quote && { quote: describeQuote(context, userId, { chat, ...quote }) })
  };
}

function describeQuote(
  context: AppContext,
  userId: string,
  quoted: Pick<IncomingMessage, 'chat' | 'author' | 'sentAt' | 'text'>
): Quote {
  const { author, text, sentAt } = quoted;
  const fingerprint = fingerprintOf(context, userId, quoted);
  const messageId = findMessageId(context.database, userId, fingerprint);
  return { text, sentAt, ...(author && { author }), ...(messageId && { messageId }) };
}
