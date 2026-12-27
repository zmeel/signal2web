import type { AppContext } from '../app-context.ts';
import { execute, inTransaction, queryAll } from '../storage/database.ts';
import { publish } from './publish.ts';

/** Selects the given IDs, in a way that works for any number of them. */
const givenIds = '(SELECT value FROM json_each(?))';

export function listChatIdsOf(
  { database }: AppContext,
  userId: string,
  messageIds: readonly string[]
): string[] {
  const sql = `SELECT DISTINCT chat_id AS id FROM messages
               WHERE user_id = ? AND id IN ${givenIds}`;
  const rows = queryAll<{ id: string }>(database, sql, userId, JSON.stringify(messageIds));
  return rows.map(({ id }) => id);
}

/**
 * Permanently deletes messages from this server, with their attachments. IDs that do
 * not exist, or belong to someone else, have no effect.
 */
export async function deleteMessages(
  context: AppContext,
  userId: string,
  ids: readonly string[]
): Promise<void> {
  const chats = listChatIdsOf(context, userId, ids);
  const given = JSON.stringify(ids);
  await removeWithFiles(context, userId, `message_id IN ${givenIds}`, given, () => {
    const sql = `DELETE FROM messages WHERE user_id = ? AND id IN ${givenIds}`;
    execute(context.database, sql, userId, given);
  });
  publish(context, userId, { chats, removedMessages: ids });
}

/** Permanently deletes chats from this server, with everything in them. */
export async function deleteChats(
  context: AppContext,
  userId: string,
  ids: readonly string[]
): Promise<void> {
  const inChats = `message_id IN (SELECT id FROM messages WHERE chat_id IN ${givenIds})`;
  const given = JSON.stringify(ids);
  await removeWithFiles(context, userId, inChats, given, () => {
    const sql = `DELETE FROM chats WHERE user_id = ? AND id IN ${givenIds}`;
    execute(context.database, sql, userId, given);
  });
  publish(context, userId, { removedChats: ids });
}

/**
 * Deletes records first and files second. If the app stops in between, the remaining
 * files have no record any more, and housekeeping removes them.
 */
export async function removeWithFiles(
  { database, attachmentFiles }: AppContext,
  userId: string,
  condition: string,
  value: string,
  remove: () => void
): Promise<void> {
  const files = inTransaction(database, () => {
    // By itself, SQLite would go through all attachments of the user.
    const sql = `SELECT id FROM attachments INDEXED BY attachments_by_message
                 WHERE user_id = ? AND ${condition}`;
    const rows = queryAll<{ id: string }>(database, sql, userId, value);
    remove();
    return rows;
  });
  // Without this, a copy of the deleted content would remain in SQLite's journal.
  database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  for (const { id } of files) await attachmentFiles.delete(userId, id);
}
