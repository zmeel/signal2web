import { maximumBulkSize, remoteDeletionPeriod } from '#lib/shared/messages.ts';
import { callApi } from '../api.ts';
import type { Chat, Message } from './open-sealed.ts';

type Kind = 'chats' | 'messages';

/** One request can hold a limited number of IDs. */
async function inParts(
  ids: readonly string[],
  action: (part: readonly string[]) => Promise<unknown>
): Promise<void> {
  for (let start = 0; start < ids.length; start += maximumBulkSize) {
    await action(ids.slice(start, start + maximumBulkSize));
  }
}

export function setArchived(
  kind: Kind,
  ids: readonly string[],
  isArchived: boolean
): Promise<void> {
  return inParts(ids, (part) => callApi('POST', `/api/${kind}/archive`, { ids: part, isArchived }));
}

export function setPinned(ids: readonly string[], isPinned: boolean): Promise<void> {
  return inParts(ids, (part) => callApi('POST', '/api/chats/pin', { ids: part, isPinned }));
}

/** The order of the list, as the server also uses: pinned chats first, then by activity. */
export function compareChats(one: Chat, other: Chat): number {
  const byPin = Number(other.isPinned) - Number(one.isPinned);
  return byPin || other.lastMessageAt - one.lastMessageAt;
}

/** Permanently deletes from this server only. */
export function deleteHere(kind: Kind, ids: readonly string[]): Promise<void> {
  return inParts(ids, (part) => callApi('POST', `/api/${kind}/delete`, { ids: part }));
}

export function canDeleteForEveryone({ author, isDeleted, sentAt }: Message): boolean {
  return !author && !isDeleted && sentAt > Date.now() - remoteDeletionPeriod;
}

export async function deleteForEveryone(chat: Chat, { sentAt }: Message): Promise<void> {
  const target = { address: chat.address, sentAt };
  await callApi('POST', `/api/chats/${chat.chatId}/remote-deletions`, target);
}
