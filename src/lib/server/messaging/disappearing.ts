import type { AppContext } from '../app-context.ts';
import { describeError, log } from '../logger.ts';
import type { IncomingTimer } from '../signal/gateway.ts';
import { queryAll } from '../storage/database.ts';
import { findChatIdByAddress, setTimer } from './chats.ts';
import { chatFingerprint } from './fingerprints.ts';
import { publish } from './publish.ts';
import { deleteMessages } from './removal.ts';

/** Signal's shortest timers are a few seconds, so once a minute would be too late. */
const checkInterval = 1000;

export function receiveTimer(
  context: AppContext,
  userId: string,
  { chatAddress, expiresIn }: IncomingTimer
): void {
  const fingerprint = chatFingerprint(context, userId, chatAddress);
  const chatId = findChatIdByAddress(context.database, userId, fingerprint);
  if (!chatId) return;
  setTimer(context.database, userId, chatId, expiresIn);
  publish(context, userId, { chats: [chatId] });
}

/** Deletes messages whose time is over, including archived ones. */
export async function deleteExpiredMessages(context: AppContext): Promise<void> {
  const sql = 'SELECT id, user_id AS userId FROM messages WHERE expires_at <= ?';
  const now = Date.now();
  const expired = queryAll<{ id: string; userId: string }>(context.database, sql, now);
  for (const [userId, messages] of Map.groupBy(expired, (message) => message.userId)) {
    const ids = messages.map(({ id }) => id);
    await deleteMessages(context, userId, ids);
  }
}

export function scheduleExpiry(context: AppContext): void {
  const check = async () => {
    try {
      await deleteExpiredMessages(context);
    } catch (error) {
      log('expiry_failed', describeError(error));
    }
    // Planned after the work is done, so two checks never overlap.
    setTimeout(() => void check(), checkInterval).unref();
  };
  void check();
}
