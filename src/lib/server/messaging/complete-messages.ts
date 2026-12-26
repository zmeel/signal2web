import type { CompletedMessage } from '../../shared/history-import.ts';
import type { SealedMessage } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { decodeBytes } from '../http/encoding.ts';
import { execute, inTransaction } from '../storage/database.ts';
import { attachUpload, type ImportTarget } from './import-history.ts';
import { findMessage } from './messages.ts';
import { requireOwnChat } from './outgoing.ts';
import { publish } from './publish.ts';

/**
 * An import can bring files that an earlier one did not have. Only the browser can see which
 * messages need them. It reads those messages, and sends them back with the files added.
 */
export function readStored(
  context: AppContext,
  { userId, chatId, address }: ImportTarget,
  ids: readonly string[]
): SealedMessage[] {
  requireOwnChat(context, userId, chatId, address);
  const messages = ids.flatMap((id) => findMessage(context.database, userId, id) ?? []);
  return messages.filter((message) => message.chatId === chatId);
}

/** Returns how many messages were changed. */
export function completeMessages(
  context: AppContext,
  target: ImportTarget,
  messages: readonly CompletedMessage[]
): number {
  const { userId, chatId, address } = target;
  requireOwnChat(context, userId, chatId, address);
  const changed = inTransaction(context.database, () =>
    messages.filter((message) => completeMessage(context, target, message)).map(({ id }) => id)
  );
  if (changed.length > 0) publish(context, userId, { chats: [chatId], messages: changed });
  return changed.length;
}

function completeMessage(
  { database }: AppContext,
  { userId, chatId }: ImportTarget,
  { id, replaces, sealed, files }: CompletedMessage
): boolean {
  const current = findMessage(database, userId, id);
  // It can have been deleted in the meantime, and must not come back.
  if (current?.chatId !== chatId || !current.sealed.startsWith(replaces)) return false;
  const sql = 'UPDATE messages SET sealed = ? WHERE id = ? AND user_id = ?';
  execute(database, sql, decodeBytes(sealed), id, userId);
  for (const file of files) attachUpload(database, userId, id, file);
  return true;
}
