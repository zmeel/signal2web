import { expect, test, vi } from 'vitest';
import { archiveMessages } from '../../src/lib/server/messaging/archive.ts';
import { listChats, markRead } from '../../src/lib/server/messaging/chats.ts';
import { deleteExpiredMessages } from '../../src/lib/server/messaging/disappearing.ts';
import { listMessages } from '../../src/lib/server/messaging/messages.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { receiveReceipt } from '../../src/lib/server/messaging/receive-receipt.ts';
import { deleteChats, deleteMessages } from '../../src/lib/server/messaging/removal.ts';
import { queryAll, type Database } from '../../src/lib/server/storage/database.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { incoming } from './support/incoming.ts';

/**
 * Tells for every query how SQLite finds the rows. It is asked afterwards, so the answers
 * are about the queries that the app really makes.
 */
function watchQueries(database: Database) {
  const prepare = vi.spyOn(database, 'prepare');
  return () => {
    const queries = new Set(prepare.mock.calls.map(([sql]) => sql));
    prepare.mockRestore();
    return [...queries]
      .filter((sql) => /^\s*(SELECT|UPDATE|DELETE)/.test(sql))
      .map((sql) => {
        const steps = queryAll<{ detail: string }>(database, `EXPLAIN QUERY PLAN ${sql}`);
        return { sql, steps: steps.map(({ detail }) => detail) };
      });
  };
}

async function setUp() {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const listPlans = watchQueries(context.database);
  await receiveMessage(context, alice.id, incoming({ expiresIn: 60 }));
  const [chat] = listChats(context.database, alice.id);
  return { context, userId: alice.id, chatId: chat?.id ?? '', listPlans };
}

/** Limited by the user alone, so it takes longer with every message in any chat. */
const goesThroughEverything =
  /SCAN (messages|attachments|reactions|receipts)|(messages|attachments)_by_user \(user_id=\?\)/;

test('everyday actions do not go through all messages of a user', async () => {
  const { context, userId, chatId, listPlans } = await setUp();
  const { messages } = listMessages(context.database, userId, { chatId, size: 50 });
  const ids = messages.map(({ id }) => id);
  markRead(context.database, userId, chatId, Date.now());
  const own = incoming({ author: undefined });
  await receiveMessage(context, userId, own);
  const person = { address: 'mira', name: 'Mira' };
  const receipt = { person, isRead: true, at: 1, sentAts: [own.sentAt], chatAddresses: ['mira'] };
  receiveReceipt(context, userId, receipt);
  archiveMessages(context, userId, ids, true);
  await deleteExpiredMessages(context);
  await deleteMessages(context, userId, ids);
  await deleteChats(context, userId, [chatId]);
  const plans = listPlans();
  expect(plans.length).toBeGreaterThan(15);
  expect(plans.filter(({ steps }) => goesThroughEverything.test(steps.join()))).toEqual([]);
});

test('a page of one chat only reads that chat', async () => {
  const { context, userId, chatId, listPlans } = await setUp();
  const position = { sentAt: 1000, id: '' };
  for (const direction of ['before', 'after'] as const) {
    const page = { chatId, [direction]: position, size: 50 };
    listMessages(context.database, userId, page);
    listMessages(context.database, userId, { ...page, isArchived: false });
  }
  const pages = listPlans().filter(({ sql }) => /FROM messages.*LIMIT/s.test(sql));
  expect(pages.length).toBeGreaterThan(3);
  for (const { steps } of pages)
    expect(steps[0]).toContain('messages_by_chat (chat_id=? AND user_id=? AND');
});
