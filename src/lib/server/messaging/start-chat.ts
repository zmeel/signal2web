import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { RequestError } from '../request-error.ts';
import type { ContactList } from '../signal/gateway.ts';
import { markActive } from './chats.ts';
import { throughSignal } from './outgoing.ts';
import { publish } from './publish.ts';
import { saveChatWith } from './save-chat.ts';

export function listContacts(context: AppContext, userId: string): Promise<ContactList> {
  const list = (accountId: string) => context.signal.listContacts(accountId);
  return throughSignal(context, userId, list, 'signal_unavailable');
}

/** Opens a chat with someone from the user's own list, so nobody else can be written to. */
export async function startChat(
  context: AppContext,
  userId: string,
  address: string
): Promise<string> {
  const { contacts } = await listContacts(context, userId);
  const contact = contacts.find((one) => one.address === address);
  const publicKey = findPublicKey(context.database, userId);
  if (!contact || !publicKey) throw new RequestError('not_found');
  const chatId = saveChatWith(context, { userId, publicKey }, contact);
  markActive(context.database, userId, chatId, Date.now());
  publish(context, userId, { chats: [chatId] });
  return chatId;
}
