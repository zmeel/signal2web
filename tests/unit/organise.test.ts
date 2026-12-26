import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { archiveChats, archiveMessages } from '../../src/lib/server/messaging/archive.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { listMessages } from '../../src/lib/server/messaging/messages.ts';
import { pinChats } from '../../src/lib/server/messaging/pin.ts';
import { receiveReaction } from '../../src/lib/server/messaging/react.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { deleteChats, deleteMessages } from '../../src/lib/server/messaging/removal.ts';
import { queryOne, type Database } from '../../src/lib/server/storage/database.ts';
import type { LiveUpdate } from '../../src/lib/shared/messages.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { gatewayWithFiles, incoming, incomingFile } from './support/incoming.ts';

function lookInside(database: Database, directory: string) {
  return {
    chatsOf: (id: string) => listChats(database, id),
    messagesOf: (id: string) => listMessages(database, id, { size: 9 }).messages,
    filesOf: (id: string) => readdirSync(join(directory, 'attachments', id)),
    countOf: (table: string) =>
      queryOne<{ n: number }>(database, `SELECT count(*) AS n FROM ${table}`)?.n
  };
}

function reactionTo(sentAt: number) {
  const target = { author: 'mira', sentAt };
  return { chatAddress: 'mira', author: undefined, target, emoji: '👍', isRemoved: false };
}

/** Two users with the same two messages; the first has a file and a reaction. */
async function setUp() {
  const app = createTestApp();
  const { gateway } = gatewayWithFiles({ file: randomBytes(100) });
  const context = { ...app.context, signal: gateway };
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  const first = incoming({ attachments: [incomingFile()] });
  for (const message of [first, incoming()]) {
    await receiveMessage(context, alice.id, message);
    await receiveMessage(context, bob.id, message);
  }
  for (const { id } of [alice, bob]) receiveReaction(context, id, reactionTo(first.sentAt));
  return { ...app, context, alice, bob, ...lookInside(context.database, app.directory) };
}

test('an archived message leaves its chat, and can be restored', async () => {
  const { context, alice, chatsOf, messagesOf } = await setUp();
  const [newest, first] = messagesOf(alice.id);
  const ids = [newest?.id ?? ''];
  archiveMessages(context, alice.id, ids, true);
  expect(chatsOf(alice.id)[0]).toMatchObject({ latest: { id: first?.id }, unread: 1 });
  const archive = { isArchived: true, size: 9 };
  expect(listMessages(context.database, alice.id, archive).messages).toMatchObject([
    { id: newest?.id }
  ]);
  archiveMessages(context, alice.id, ids, false);
  expect(chatsOf(alice.id)[0]).toMatchObject({ latest: { id: newest?.id }, unread: 2 });
});

test('an archived chat returns when a new message arrives', async () => {
  const { context, alice, chatsOf } = await setUp();
  archiveChats(context, alice.id, [chatsOf(alice.id)[0]?.id ?? ''], true);
  expect(chatsOf(alice.id)[0]?.isArchived).toBe(true);
  await receiveMessage(context, alice.id, incoming());
  expect(chatsOf(alice.id)[0]?.isArchived).toBe(false);
});

test('a pinned chat stays above chats with newer messages', async () => {
  const { context, alice, bob, chatsOf } = await setUp();
  const ana = { kind: 'direct', address: 'ana', title: 'Ana' } as const;
  await receiveMessage(context, alice.id, incoming({ chat: ana }));
  const [newer = '', older = ''] = chatsOf(alice.id).map(({ id }) => id);
  pinChats(context, alice.id, [older], true);
  expect(chatsOf(alice.id)).toMatchObject([
    { id: older, isPinned: true },
    { id: newer, isPinned: false }
  ]);
  expect(chatsOf(bob.id)[0]?.isPinned).toBe(false);
  pinChats(context, alice.id, [older], false);
  expect(chatsOf(alice.id).map(({ id }) => id)).toEqual([newer, older]);
});

test('an archived chat is not pinned, and cannot be', async () => {
  const { context, alice, chatsOf } = await setUp();
  const ids = [chatsOf(alice.id)[0]?.id ?? ''];
  pinChats(context, alice.id, ids, true);
  archiveChats(context, alice.id, ids, true);
  expect(chatsOf(alice.id)[0]).toMatchObject({ isArchived: true, isPinned: false });
  pinChats(context, alice.id, ids, true);
  expect(chatsOf(alice.id)[0]?.isPinned).toBe(false);
});

test('deleting messages removes their files and reactions, and nothing else', async () => {
  const { context, alice, bob, chatsOf, messagesOf, filesOf, countOf } = await setUp();
  const [newest, first] = messagesOf(alice.id);
  await deleteMessages(context, alice.id, [first?.id ?? '']);
  expect(messagesOf(alice.id)).toMatchObject([{ id: newest?.id }]);
  expect(chatsOf(alice.id)).toHaveLength(1);
  expect(filesOf(alice.id)).toEqual([]);
  expect(messagesOf(bob.id)).toHaveLength(2);
  expect(filesOf(bob.id)).toHaveLength(1);
  expect(countOf('reactions')).toBe(1);
});

test('deleting a chat removes everything in it, archived messages included', async () => {
  const { context, alice, bob, chatsOf, messagesOf, filesOf } = await setUp();
  archiveMessages(context, alice.id, [messagesOf(alice.id)[1]?.id ?? ''], true);
  await deleteChats(context, alice.id, [chatsOf(alice.id)[0]?.id ?? '']);
  expect(chatsOf(alice.id)).toEqual([]);
  expect(messagesOf(alice.id)).toEqual([]);
  expect(filesOf(alice.id)).toEqual([]);
  expect(chatsOf(bob.id)).toHaveLength(1);
  expect(filesOf(bob.id)).toHaveLength(1);
});

test('nobody can archive, pin or delete what belongs to someone else', async () => {
  const { context, alice, bob, chatsOf, messagesOf, filesOf } = await setUp();
  const before = { chats: chatsOf(alice.id), messages: messagesOf(alice.id) };
  const chatIds = before.chats.map(({ id }) => id);
  const messageIds = before.messages.map(({ id }) => id);
  archiveChats(context, bob.id, chatIds, true);
  pinChats(context, bob.id, chatIds, true);
  archiveMessages(context, bob.id, messageIds, true);
  await deleteMessages(context, bob.id, messageIds);
  await deleteChats(context, bob.id, chatIds);
  expect({ chats: chatsOf(alice.id), messages: messagesOf(alice.id) }).toEqual(before);
  expect(filesOf(alice.id)).toHaveLength(1);
});

test('open pages hear about changes, but only those of the same user', async () => {
  const { context, alice, bob, messagesOf } = await setUp();
  const heard: Record<string, LiveUpdate[]> = { alice: [], bob: [] };
  for (const [name, { id }] of Object.entries({ alice, bob })) {
    const send = (update: LiveUpdate) => void heard[name]?.push(update);
    context.liveUpdates.subscribe(id, { send, close: () => {} });
  }
  const id = messagesOf(alice.id)[0]?.id ?? '';
  await deleteMessages(context, alice.id, [id]);
  expect(heard['alice']).toMatchObject([{ chats: [{ unread: 1 }], removedMessages: [id] }]);
  expect(heard['bob']).toEqual([]);
});

test('no trace of deleted content remains in the database files', async () => {
  const { context, directory, alice, messagesOf } = await setUp();
  const sealed = Buffer.from(messagesOf(alice.id)[0]?.sealed ?? '', 'base64');
  const trace = sealed.subarray(0, 40);
  const files = () => readdirSync(directory).filter((name) => name.includes('.db'));
  const hasTrace = () =>
    files().some((name) => readFileSync(join(directory, name)).includes(trace));
  expect(hasTrace()).toBe(true);
  const ids = messagesOf(alice.id).map(({ id }) => id);
  await deleteMessages(context, alice.id, ids);
  expect(hasTrace()).toBe(false);
});
