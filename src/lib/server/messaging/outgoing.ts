import type { SealedChat } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { describeError, log } from '../logger.ts';
import { RequestError, type ErrorCode } from '../request-error.ts';
import { groupPrefix } from '../signal/gateway.ts';
import { SignalApiError } from '../signal/signal-api-error.ts';
import { findChatIdByAddress, requireChat, setNewIdentity } from './chats.ts';
import { chatFingerprint } from './fingerprints.ts';
import { publish } from './publish.ts';
import { findSignalAccount } from './signal-accounts.ts';

/**
 * The server cannot read the address of a chat, so the browser sends it along. This
 * check stops a message from going to anyone else than the chat it is stored in.
 */
export function requireOwnChat(
  context: AppContext,
  userId: string,
  chatId: string,
  address: string
): SealedChat {
  const fingerprint = chatFingerprint(context, userId, address);
  const found = findChatIdByAddress(context.database, userId, fingerprint);
  if (found !== chatId) throw new RequestError('not_found');
  return requireChat(context.database, userId, chatId);
}

/** Uses the Signal account of the user, and hides technical failures from the browser. */
export async function throughSignal<Result>(
  { database, masterKey }: AppContext,
  userId: string,
  action: (accountId: string) => Promise<Result>,
  failure: ErrorCode = 'send_failed'
): Promise<Result> {
  const account = findSignalAccount(database, masterKey, userId);
  if (!account) throw new RequestError('not_linked');
  try {
    return await action(account.accountId);
  } catch (error) {
    log('send_failed', describeError(error));
    const reason = error instanceof SignalApiError ? error.reason : undefined;
    if (reason === 'untrusted_identity') throw new RequestError('identity_changed');
    throw new RequestError(reason === 'unavailable' ? 'signal_unavailable' : failure);
  }
}

/** Sends something to a chat. If Signal distrusts the contact, the chat starts showing that. */
export async function sendToChat<Result>(
  context: AppContext,
  userId: string,
  chat: { readonly id: string; readonly address: string },
  action: (accountId: string) => Promise<Result>
): Promise<Result> {
  try {
    return await throughSignal(context, userId, action);
  } catch (error) {
    const isUntrusted = error instanceof RequestError && error.code === 'identity_changed';
    // For a group it is unknown which member it is about.
    if (isUntrusted && !chat.address.startsWith(groupPrefix)) {
      setNewIdentity(context.database, userId, chat.id, true);
      publish(context, userId, { chats: [chat.id] });
    }
    throw error;
  }
}
