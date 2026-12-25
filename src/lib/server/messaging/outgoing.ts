import type { SealedChat } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { describeError, log } from '../logger.ts';
import { RequestError } from '../request-error.ts';
import { findChatIdByAddress, requireChat } from './chats.ts';
import { chatFingerprint } from './fingerprints.ts';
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
  action: (number: string) => Promise<Result>
): Promise<Result> {
  const account = findSignalAccount(database, masterKey, userId);
  if (!account) throw new RequestError('not_found');
  try {
    return await action(account.number);
  } catch (error) {
    log('send_failed', describeError(error));
    throw new RequestError('send_failed');
  }
}
