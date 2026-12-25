import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { deleteOrphanedFiles } from '../../src/lib/server/messaging/attachments.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { listMessages } from '../../src/lib/server/messaging/messages.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { SignalConnections } from '../../src/lib/server/messaging/signal-connections.ts';
import { extraDemoMessage } from '../../src/lib/server/signal/demo-messages.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { gatewayWithFiles, incoming, incomingFile } from './support/incoming.ts';

test('receives for accounts that were linked before a restart', async () => {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  new SignalConnections(context).start();
  context.demo.deliverHistory(alice.accountId);
  const areAllThere = () => expect(listChats(context.database, alice.id)).toHaveLength(5);
  await vi.waitFor(areAllThere, { timeout: 4000 });
});

test('unlinking removes chats and files, and stops receiving', async () => {
  const { context, directory } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const connections = new SignalConnections(context);
  connections.start();
  context.demo.deliverHistory(alice.accountId);
  await connections.unlink(alice.id);
  context.demo.deliver(alice.accountId, extraDemoMessage);
  expect(listChats(context.database, alice.id)).toEqual([]);
  expect(existsSync(join(directory, 'attachments', alice.id))).toBe(false);
});

test('cleans up old files without a record, and only those', async () => {
  const { context, directory } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const { gateway } = gatewayWithFiles({ file: randomBytes(10) });
  const message = incoming({ attachments: [incomingFile()] });
  await receiveMessage({ ...context, signal: gateway }, alice.id, message);
  const folder = join(directory, 'attachments', alice.id);
  const [kept = ''] = readdirSync(folder);
  const [orphan, recent] = ['o'.repeat(22), 'r'.repeat(22)];
  for (const id of [orphan, recent]) await context.attachmentFiles.write(alice.id, id, oneByte());
  for (const id of [kept, orphan]) utimesSync(join(folder, id), 0, 0);
  await deleteOrphanedFiles(context.database, context.attachmentFiles);
  expect(readdirSync(folder).toSorted()).toEqual([kept, recent].toSorted());
});

async function* oneByte() {
  yield new Uint8Array(1);
}

test('pages through a long chat without gaps or repeats', async () => {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  // Equal times are the difficult case for paging.
  for (let index = 0; index < 120; index += 1) {
    const author = { address: `author-${index}`, name: 'Author' };
    await receiveMessage(context, alice.id, incoming({ author, sentAt: 1000 }));
  }
  const chatId = listChats(context.database, alice.id)[0]?.id ?? '';
  const seen = new Set<string>();
  let before;
  do {
    const page = listMessages(context.database, alice.id, { chatId, before, size: 50 });
    for (const { id } of page.messages) seen.add(id);
    const [sentAt, id = ''] = page.older?.split('.') ?? [];
    before = page.older ? { sentAt: Number(sentAt), id } : undefined;
  } while (before);
  expect(seen.size).toBe(120);
});
