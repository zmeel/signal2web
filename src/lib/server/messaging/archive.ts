import type { AppContext } from '../app-context.ts';
import { execute } from '../storage/database.ts';
import { publish } from './publish.ts';
import { listChatIdsOf } from './removal.ts';

/**
 * An archived chat is no longer pinned, as in Signal. IDs of chats that do not exist, or belong
 * to someone else, have no effect.
 */
export function archiveChats(
  context: AppContext,
  userId: string,
  ids: readonly string[],
  isArchived: boolean
): void {
  const sql = `UPDATE chats SET is_archived = ?, is_pinned = 0
               WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))`;
  execute(context.database, sql, isArchived ? 1 : 0, userId, JSON.stringify(ids));
  publish(context, userId, { chats: ids });
}

/** Archived messages leave their chat, but can still be found and restored. */
export function archiveMessages(
  context: AppContext,
  userId: string,
  ids: readonly string[],
  isArchived: boolean
): void {
  const sql = `UPDATE messages SET is_archived = ?
               WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))`;
  execute(context.database, sql, isArchived ? 1 : 0, userId, JSON.stringify(ids));
  publish(context, userId, { chats: listChatIdsOf(context, userId, ids), messages: ids });
}
