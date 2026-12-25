import type { OutgoingReaction, ReactionContent } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import type { IncomingReaction } from '../signal/gateway.ts';
import { messageFingerprint, reactionFingerprint } from './fingerprints.ts';
import { findMessage, findMessageId } from './messages.ts';
import { requireOwnChat, sendToChat } from './outgoing.ts';
import { deleteReaction, saveReaction } from './reactions.ts';
import { RequestError } from '../request-error.ts';
import { publish } from './publish.ts';

/** Reactions to messages that are not stored here are ignored, as in Signal itself. */
export function receiveReaction(
  context: AppContext,
  userId: string,
  { chatAddress, target, ...reaction }: IncomingReaction
): void {
  const fingerprint = messageFingerprint(context, userId, chatAddress, target);
  const messageId = findMessageId(context.database, userId, fingerprint);
  if (messageId) storeReaction(context, userId, messageId, reaction);
}

function storeReaction(
  context: AppContext,
  userId: string,
  messageId: string,
  { author, emoji, isRemoved }: Pick<IncomingReaction, 'author' | 'emoji' | 'isRemoved'>
): void {
  const { database } = context;
  const publicKey = findPublicKey(database, userId);
  const message = findMessage(database, userId, messageId);
  if (!publicKey || !message) return;
  const fingerprint = reactionFingerprint(context, messageId, author?.address);
  const content: ReactionContent = { messageId, ...(author && { author }), emoji };
  if (isRemoved) deleteReaction(database, { messageId, userId, fingerprint });
  else {
    const sealed = sealForUser(publicKey, content);
    saveReaction(database, { messageId, userId, fingerprint, sealed });
  }
  publish(context, userId, { chats: [message.chatId], messages: [messageId] });
}

export async function sendReaction(
  context: AppContext,
  userId: string,
  chatId: string,
  { address, target, emoji, isRemoved }: OutgoingReaction
): Promise<void> {
  requireOwnChat(context, userId, chatId, address);
  const signalTarget = { author: target.author ?? undefined, sentAt: target.sentAt };
  const fingerprint = messageFingerprint(context, userId, address, signalTarget);
  const messageId = findMessageId(context.database, userId, fingerprint);
  if (!messageId) throw new RequestError('not_found');
  const reaction = { chatAddress: address, target: signalTarget, emoji, isRemoved };
  const chat = { id: chatId, address };
  await sendToChat(context, userId, chat, (accountId) => context.signal.react(accountId, reaction));
  storeReaction(context, userId, messageId, { author: undefined, emoji, isRemoved });
}
