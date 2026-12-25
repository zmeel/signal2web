import type {
  ChatDetails,
  MessageContent,
  ReactionContent,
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
  readonly expiresIn: number | null;
  readonly latest: Message | undefined;
}

export interface Message extends MessageContent {
  readonly sentAt: number;
  readonly isArchived: boolean;
  readonly expiresIn: number | null;
  readonly reactions: readonly ReactionContent[];
}

async function open<Content>(sealed: string, keyPair: KeyPair): Promise<Content> {
  const sodium = await loadSodium();
  const { publicKey, privateKey } = keyPair;
  const bytes = sodium.crypto_box_seal_open(decode(sodium, sealed), publicKey, privateKey);
  return JSON.parse(sodium.to_string(bytes), (_, value: unknown) =>
    typeof value === 'string' ? neutralise(value) : value
  ) as Content;
}

function requireSame(expected: string, actual: string): void {
  if (expected !== actual) throw new Error('A stored record is not in its original place');
}

export async function openChat(chat: SealedChat, keyPair: KeyPair): Promise<Chat> {
  const details = await open<ChatDetails>(chat.sealed, keyPair);
  requireSame(chat.id, details.chatId);
  const { lastMessageAt, unread, isArchived, expiresIn } = chat;
  const latest = chat.latest ? await openMessage(chat.latest, keyPair) : undefined;
  return { ...details, lastMessageAt, unread, isArchived, expiresIn, latest };
}

export async function openMessage(message: SealedMessage, keyPair: KeyPair): Promise<Message> {
  const content = await open<MessageContent>(message.sealed, keyPair);
  requireSame(message.chatId, content.chatId);
  requireSame(message.id, content.messageId);
  const reactions = await Promise.all(
    message.reactions.map((sealed) => open<ReactionContent>(sealed, keyPair))
  );
  for (const { messageId } of reactions) requireSame(message.id, messageId);
  const { sentAt, isArchived, expiresIn } = message;
  return { ...content, sentAt, isArchived, expiresIn, reactions };
}
