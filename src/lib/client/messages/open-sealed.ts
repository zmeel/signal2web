import type {
  ChatDetails,
  EditContent,
  MessageContent,
  ReactionContent,
  ReceiptCounts,
  SealedChat,
  SealedMessage
} from '#lib/shared/messages.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { decode, loadSodium } from '../keys/sodium.ts';
import { neutralise } from './safe-text.ts';

export interface Chat extends ChatDetails {
  readonly lastMessageAt: number;
  readonly unread: number;
  readonly isArchived: boolean;
  readonly isPinned: boolean;
  readonly expiresIn: number | null;
  readonly hasNewIdentity: boolean;
  readonly latest: Message | undefined;
}

export interface Message extends MessageContent {
  readonly sentAt: number;
  readonly isEdited: boolean;
  readonly isArchived: boolean;
  readonly expiresIn: number | null;
  readonly reactions: readonly ReactionContent[];
  /** Null when it is unknown, or not about a message of the user. */
  readonly receipts: ReceiptCounts | null;
  /** Words of WhatsApp itself, about the chat or in place of a message. */
  readonly remark?: 'chat' | 'message';
}

/** Somebody else could have written any text in it. */
export function parseSafely<Content>(text: string): Content {
  return JSON.parse(text, (_, value: unknown) =>
    typeof value === 'string' ? neutralise(value) : value
  ) as Content;
}

export async function openSealed<Content>(sealed: string, keyPair: KeyPair): Promise<Content> {
  return openSealedBytes<Content>(decode(await loadSodium(), sealed), keyPair);
}

export async function openSealedBytes<Content>(
  sealed: Uint8Array,
  { publicKey, privateKey }: KeyPair
): Promise<Content> {
  const sodium = await loadSodium();
  const bytes = sodium.crypto_box_seal_open(sealed, publicKey, privateKey);
  return parseSafely<Content>(sodium.to_string(bytes));
}

export function requireSame(expected: string, actual: string): void {
  if (expected !== actual) throw new Error('A stored record is not in its original place');
}

export async function openChat(chat: SealedChat, keyPair: KeyPair): Promise<Chat> {
  const details = await openSealed<ChatDetails>(chat.sealed, keyPair);
  requireSame(chat.id, details.chatId);
  const { lastMessageAt, unread, isArchived, isPinned, expiresIn, hasNewIdentity } = chat;
  const latest = chat.latest ? await openMessage(chat.latest, keyPair) : undefined;
  const state = { lastMessageAt, unread, isArchived, isPinned, expiresIn, hasNewIdentity };
  return { ...details, ...state, latest };
}

/** The message as it was sent, without what happened to it later. */
export async function openContent(
  { id, chatId, sealed }: SealedMessage,
  keyPair: KeyPair
): Promise<MessageContent> {
  const content = await openSealed<MessageContent>(sealed, keyPair);
  requireSame(chatId, content.chatId);
  requireSame(id, content.messageId);
  return content;
}

export async function openMessage(message: SealedMessage, keyPair: KeyPair): Promise<Message> {
  const original = await openContent(message, keyPair);
  const edit = message.edit ? await openSealed<EditContent>(message.edit, keyPair) : undefined;
  if (edit) requireSame(message.id, edit.messageId);
  const content = { ...original, ...edit };
  const reactions = await Promise.all(
    message.reactions.map((sealed) => openSealed<ReactionContent>(sealed, keyPair))
  );
  for (const { messageId } of reactions) requireSame(message.id, messageId);
  const { sentAt, isArchived, expiresIn, receipts } = message;
  const isEdited = edit !== undefined;
  return { ...content, sentAt, isEdited, isArchived, expiresIn, reactions, receipts };
}
