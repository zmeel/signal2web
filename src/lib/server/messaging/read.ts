import type { ReadMark, ReadMessage } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import type { ReadElsewhere } from '../signal/gateway.ts';
import { markRead } from './chats.ts';
import { messageFingerprint } from './fingerprints.ts';
import { findMessage, findMessageId } from './messages.ts';
import { requireOwnChat, throughSignal } from './outgoing.ts';
import { publish } from './publish.ts';

function findRead(
  context: AppContext,
  userId: string,
  chatAddress: string,
  { author, sentAt }: ReadMessage
): string | undefined {
  const target = { author, sentAt };
  const fingerprint = messageFingerprint(context, userId, chatAddress, target);
  return findMessageId(context.database, userId, fingerprint);
}

/** Marks a chat as read up to a message that the user saw on another device. */
export function receiveRead(context: AppContext, userId: string, read: ReadElsewhere): void {
  const { database } = context;
  const ids = read.chatAddresses.flatMap(
    (address) => findRead(context, userId, address, read) ?? []
  );
  const message = ids[0] && findMessage(database, userId, ids[0]);
  if (!message) return;
  markRead(database, userId, message.chatId, message.sentAt);
  publish(context, userId, { chats: [message.chatId] });
}

/** Marks a chat as read here, and on the user's other devices. */
export function readChat(
  context: AppContext,
  userId: string,
  chatId: string,
  { address, until, messages }: ReadMark
): void {
  requireOwnChat(context, userId, chatId, address);
  markRead(context.database, userId, chatId, until);
  // The user may have the app open elsewhere, where the chat still shows as unread.
  publish(context, userId, { chats: [chatId] });
  // Only what is stored in this chat, so nobody gets a confirmation of anything else.
  const known = messages.filter((message) => findRead(context, userId, address, message));
  void confirmRead(context, userId, known);
}

/** Runs in the background: reading must not wait for Signal, nor fail because of it. */
async function confirmRead(
  context: AppContext,
  userId: string,
  messages: readonly ReadMessage[]
): Promise<void> {
  if (messages.length === 0) return;
  try {
    await throughSignal(context, userId, (accountId) =>
      context.signal.confirmRead(accountId, messages)
    );
  } catch {
    // Already in the log. The chat is read here, which is what counts most.
  }
}
