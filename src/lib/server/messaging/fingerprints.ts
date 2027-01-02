import type { AppContext } from '../app-context.ts';
import type { MessageTarget } from '../signal/gateway.ts';

/**
 * Keyed fingerprints with which the server recognises chats and messages, without
 * storing readable addresses. All of them include the user, so equal contacts of two
 * users get different fingerprints.
 */
export function chatFingerprint(
  { masterKey }: AppContext,
  userId: string,
  address: string
): Uint8Array {
  return masterKey.fingerprint('chat', userId, address);
}

export function messageFingerprint(
  { masterKey }: AppContext,
  userId: string,
  chatAddress: string,
  { author, sentAt }: MessageTarget
): Uint8Array {
  return masterKey.fingerprint('message', userId, chatAddress, author ?? '', sentAt);
}

export function receiptFingerprint(
  { masterKey }: AppContext,
  messageId: string,
  address: string
): Uint8Array {
  return masterKey.fingerprint('receipt', messageId, address);
}

export function reactionFingerprint(
  { masterKey }: AppContext,
  messageId: string,
  author: string | undefined
): Uint8Array {
  return masterKey.fingerprint('reaction', messageId, author ?? '');
}
