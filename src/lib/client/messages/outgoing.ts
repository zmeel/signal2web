import { maximumFileSize } from '#lib/shared/attachment-format.ts';
import {
  maximumReadMessages,
  type MessageNotice,
  type OutgoingAttachment,
  type OutgoingMessage,
  type OutgoingReaction,
  type ReadMark,
  type StoredFile
} from '#lib/shared/messages.ts';
import { ApiError, callApi, uploadFile } from '../api.ts';
import type { Chat, Message } from './open-sealed.ts';

export const noticeNames: Record<MessageNotice, string> = {
  sticker: 'Sticker',
  view_once: 'View-once media',
  poll: 'Poll',
  payment: 'Payment',
  contact: 'Shared contact'
};

export interface Draft {
  readonly text: string;
  readonly files: readonly File[];
  readonly replyTo: Message | undefined;
}

function toQuote(message: Message | undefined): OutgoingMessage['quote'] {
  if (!message) return null;
  const { author, sentAt } = message;
  const text = previewText(message);
  return { author: author?.address ?? null, name: author?.name ?? '', sentAt, text };
}

async function upload(file: File): Promise<OutgoingAttachment> {
  const stored = await uploadFile<StoredFile>('/api/uploads', file);
  const contentType = file.type || 'application/octet-stream';
  return { ...stored, name: file.name.slice(0, 255) || 'file', contentType, size: file.size };
}

export async function sendDraft(chat: Chat, { text, files, replyTo }: Draft): Promise<void> {
  const totalSize = files.reduce((total, { size }) => total + size, 0);
  if (totalSize > maximumFileSize) throw new ApiError('too_large');
  const attachments: OutgoingAttachment[] = [];
  // One by one, so the server can keep count of the available space.
  for (const file of files) attachments.push(await upload(file));
  const { chatId, address } = chat;
  const message: OutgoingMessage = { address, text, quote: toQuote(replyTo), attachments };
  await callApi('POST', `/api/chats/${chatId}/messages`, message);
}

export function ownReaction({ reactions }: Message): string | undefined {
  return reactions.find(({ author }) => !author)?.emoji;
}

/** Choosing the same emoji again takes the reaction back, as in Signal. */
export async function toggleReaction(chat: Chat, message: Message, emoji: string): Promise<void> {
  const { author, sentAt } = message;
  const reaction: OutgoingReaction = {
    address: chat.address,
    target: { author: author?.address ?? null, sentAt },
    emoji,
    isRemoved: ownReaction(message) === emoji
  };
  await callApi('POST', `/api/chats/${chat.chatId}/reactions`, reaction);
}

/** One line that stands for the whole message, such as in the list of chats. */
export function previewText({ text, attachments, isDeleted, notice }: Message): string {
  if (isDeleted) return 'Message deleted';
  const files = attachments.map(({ name }) => name).join(', ');
  return [notice && noticeNames[notice], text || files].filter(Boolean).join(': ');
}

/**
 * Tells the server up to where a chat has been read, and which messages that concerns.
 * Signal passes this on to the authors, if the user allows that in the settings of Signal.
 */
export async function confirmRead(chat: Chat, shown: readonly Message[]): Promise<void> {
  const { chatId, address, unread, lastMessageAt: until } = chat;
  const received = shown.flatMap(({ author, sentAt }) =>
    author ? [{ author: author.address, sentAt }] : []
  );
  const messages = received.slice(-Math.min(unread, maximumReadMessages));
  const mark: ReadMark = { address, until, messages };
  await callApi('POST', `/api/chats/${chatId}/read`, mark);
}
