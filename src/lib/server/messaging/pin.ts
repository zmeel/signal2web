import type { AppContext } from '../app-context.ts';
import { execute } from '../storage/database.ts';
import { publish } from './publish.ts';

/**
 * Pinned chats stay at the top of the list, so an archived chat cannot be pinned. IDs of chats
 * that do not exist, or belong to someone else, have no effect.
 */
export function pinChats(
  context: AppContext,
  userId: string,
  ids: readonly string[],
  isPinned: boolean
): void {
  const sql = `UPDATE chats SET is_pinned = ?
               WHERE user_id = ? AND is_archived = 0 AND id IN (SELECT value FROM json_each(?))`;
  execute(context.database, sql, isPinned ? 1 : 0, userId, JSON.stringify(ids));
  publish(context, userId, { chats: ids });
}
