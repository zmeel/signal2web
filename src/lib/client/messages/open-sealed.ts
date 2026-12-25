import type {
  ChatDetails,
  MessageContent,
  SealedChat,
  SealedMessage
} from '#lib/shared/messages.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { decode, loadSodium } from '../keys/sodium.ts';

export interface Chat extends ChatDetails {
  readonly lastMessageAt: number;
}

export interface Message extends MessageContent {
  readonly sentAt: number;
}

async function open(sealed: string, { publicKey, privateKey }: KeyPair): Promise<unknown> {
  const sodium = await loadSodium();
  const bytes = sodium.crypto_box_seal_open(decode(sodium, sealed), publicKey, privateKey);
  return JSON.parse(sodium.to_string(bytes));
}

function requireSame(expected: string, actual: string): void {
  if (expected !== actual) throw new Error('A stored record is not in its original place');
}

export async function openChat(chat: SealedChat, keyPair: KeyPair): Promise<Chat> {
  const details = (await open(chat.sealed, keyPair)) as ChatDetails;
  requireSame(chat.id, details.chatId);
  return { ...details, lastMessageAt: chat.lastMessageAt };
}

export async function openMessage(message: SealedMessage, keyPair: KeyPair): Promise<Message> {
  const content = (await open(message.sealed, keyPair)) as MessageContent;
  requireSame(message.chatId, content.chatId);
  requireSame(message.id, content.messageId);
  return { ...content, sentAt: message.sentAt };
}
