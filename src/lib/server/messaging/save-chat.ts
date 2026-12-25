import type { ChatDetails } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import { inTransaction } from '../storage/database.ts';
import { hasName, type Contact } from '../signal/gateway.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import { findChatIdByAddress, saveChat } from './chats.ts';
import { chatFingerprint } from './fingerprints.ts';
import { publish } from './publish.ts';

/** Whose chat or message it is, and with which key it has to be sealed. */
export interface Recipient {
  readonly userId: string;
  readonly publicKey: Uint8Array;
}

/** Creates the chat if it does not exist yet, and brings its name up to date. */
export function saveChatWith(
  context: AppContext,
  { userId, publicKey }: Recipient,
  contact: Contact
): string {
  const { kind, address, title } = contact;
  const fingerprint = chatFingerprint(context, userId, address);
  const known = findChatIdByAddress(context.database, userId, fingerprint);
  // The chat may have a real name, which the server cannot read to compare.
  if (known && !hasName(contact)) return known;
  const id = known ?? createId();
  const details: ChatDetails = { chatId: id, kind, address, title };
  const sealed = sealForUser(publicKey, details);
  saveChat(context.database, { id, userId, fingerprint, sealed });
  return id;
}

/** Gives existing chats their new names. Nothing is stored about anyone else. */
export function receiveNames(
  context: AppContext,
  userId: string,
  contacts: readonly Contact[]
): void {
  const publicKey = findPublicKey(context.database, userId);
  if (!publicKey) return;
  const isChat = ({ address }: Contact) =>
    findChatIdByAddress(context.database, userId, chatFingerprint(context, userId, address));
  const chats = inTransaction(context.database, () =>
    contacts.filter(isChat).map((one) => saveChatWith(context, { userId, publicKey }, one))
  );
  if (chats.length > 0) publish(context, userId, { chats });
}
