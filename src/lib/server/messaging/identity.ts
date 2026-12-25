import type { Person } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { markActive, setNewIdentity } from './chats.ts';
import { requireOwnChat, throughSignal } from './outgoing.ts';
import { publish } from './publish.ts';
import { saveChatWith } from './save-chat.ts';

/**
 * Signal holds back messages of a contact whose encryption key changed. That is normal
 * after a new phone, but also what an eavesdropper would cause, so the user has to know.
 */
export function receiveNewIdentity(
  context: AppContext,
  userId: string,
  { address, name }: Person
): void {
  const { database } = context;
  const publicKey = findPublicKey(database, userId);
  if (!publicKey) return;
  const contact = { kind: 'direct', address, title: name } as const;
  const chatId = saveChatWith(context, { userId, publicKey }, contact);
  setNewIdentity(database, userId, chatId, true);
  markActive(database, userId, chatId, Date.now());
  publish(context, userId, { chats: [chatId] });
}

export async function acceptIdentity(
  context: AppContext,
  userId: string,
  chatId: string,
  address: string
): Promise<void> {
  requireOwnChat(context, userId, chatId, address);
  await throughSignal(context, userId, (accountId) =>
    context.signal.acceptIdentity(accountId, address)
  );
  setNewIdentity(context.database, userId, chatId, false);
  publish(context, userId, { chats: [chatId] });
}
