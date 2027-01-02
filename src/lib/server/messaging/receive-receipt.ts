import type { ReceiptContent } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { sealForUser } from '../security/sealing.ts';
import type { IncomingReceipt } from '../signal/gateway.ts';
import { inTransaction } from '../storage/database.ts';
import { messageFingerprint, receiptFingerprint } from './fingerprints.ts';
import { findMessageId } from './messages.ts';
import { publish } from './publish.ts';
import { expectReceipts, saveReceipt } from './receipts.ts';

/** Somebody received or read messages of the user. One receipt can be about many of them. */
export function receiveReceipt(
  context: AppContext,
  userId: string,
  receipt: IncomingReceipt
): void {
  const found = receipt.sentAts.map((sentAt) => findOwnMessage(context, userId, receipt, sentAt));
  const known = found.flatMap((id) => id ?? []);
  const changed = inTransaction(context.database, () =>
    known.filter((messageId) => store(context, userId, messageId, receipt))
  );
  if (changed.length > 0) publish(context, userId, { messages: changed });
  if (known.length < found.length) context.earlyReceipts.keep(userId, receipt);
}

/** Without an author in the fingerprint, this finds only what the user wrote. */
function findOwnMessage(
  context: AppContext,
  userId: string,
  { chatAddresses }: IncomingReceipt,
  sentAt: number
): string | undefined {
  for (const address of chatAddresses) {
    const fingerprint = messageFingerprint(context, userId, address, { author: undefined, sentAt });
    const messageId = findMessageId(context.database, userId, fingerprint);
    if (messageId) return messageId;
  }
  return undefined;
}

function store(
  context: AppContext,
  userId: string,
  messageId: string,
  { person, isRead, at }: IncomingReceipt
): boolean {
  const publicKey = findPublicKey(context.database, userId);
  if (!publicKey) return false;
  const content: ReceiptContent = { messageId, person, isRead, at };
  const fingerprint = receiptFingerprint(context, messageId, person.address);
  const sealed = sealForUser(publicKey, content);
  return saveReceipt(context.database, { messageId, userId, fingerprint, isRead, sealed });
}

/** For a message of the user that was just stored, and may have been received already. */
export function startReceipts(
  context: AppContext,
  userId: string,
  messageId: string,
  { chat, sentAt }: { readonly chat: { readonly address: string }; readonly sentAt: number }
): void {
  expectReceipts(context.database, userId, messageId);
  const early = context.earlyReceipts.find(userId, chat.address, sentAt);
  for (const receipt of early) store(context, userId, messageId, receipt);
}
