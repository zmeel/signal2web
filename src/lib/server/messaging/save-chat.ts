import type { ChatDetails } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import type { Contact } from '../signal/gateway.ts';
import { findChatIdByAddress, saveChat } from './chats.ts';
import { chatFingerprint } from './fingerprints.ts';

/** Whose chat or message it is, and with which key it has to be sealed. */
export interface Recipient {
  readonly userId: string;
  readonly publicKey: Uint8Array;
}

/** Creates the chat if it does not exist yet, and brings its name up to date. */
export function saveChatWith(
  context: AppContext,
  { userId, publicKey }: Recipient,
  { kind, address, title }: Contact
): string {
  const fingerprint = chatFingerprint(context, userId, address);
  const id = findChatIdByAddress(context.database, userId, fingerprint) ?? createId();
  const details: ChatDetails = { chatId: id, kind, address, title };
  const sealed = sealForUser(publicKey, details);
  saveChat(context.database, { id, userId, fingerprint, sealed });
  return id;
}
