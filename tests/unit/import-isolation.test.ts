import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import type { MessageToImport } from '../../src/lib/shared/history-import.ts';
import { ownsAttachment } from '../../src/lib/server/messaging/attachments.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { deleteSignalAccount } from '../../src/lib/server/messaging/signal-accounts.ts';
import { createId } from '../../src/lib/server/security/tokens.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { connect } from './support/history-import.ts';

const address = 'mira';

function sealed(): string {
  return randomBytes(100).toString('base64url');
}

function oldMessage(changes: Partial<MessageToImport> = {}): MessageToImport {
  const empty = { edit: null, reactions: [], files: [] };
  return { id: createId(), author: address, sentAt: 1000, sealed: sealed(), ...empty, ...changes };
}

async function setUp() {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  const api = { alice: connect(context, alice.id), bob: connect(context, bob.id) };
  const chat = { address, sealed: sealed(), isArchived: false };
  const chatId = await api.alice.createChat({ ...chat, id: createId() });
  return { context, alice, bob, api, chat, chatId };
}

test('nobody can import into the chat of somebody else', async () => {
  const { context, alice, api, chatId } = await setUp();
  const messages = { address, messages: [oldMessage()] };
  await expect(api.bob.store(chatId, messages)).rejects.toThrow('not_found');
  await expect(api.bob.findKnown(chatId, messages)).rejects.toThrow('not_found');
  expect(listChats(context.database, alice.id)[0]?.latest).toBeNull();
});

test('two users with the same contact get separate chats', async () => {
  const { api, chat, chatId } = await setUp();
  const other = await api.bob.createChat({ ...chat, id: createId() });
  expect(other).not.toBe(chatId);
  await api.alice.store(chatId, { address, messages: [oldMessage()] });
  const lookup = { address, messages: [{ author: address, sentAt: 1000 }] };
  expect(await api.bob.findKnown(other, lookup)).toEqual([null]);
});

test('the uploaded file of somebody else cannot be attached', async () => {
  const { context, alice, bob, api, chatId } = await setUp();
  const file = await api.bob.upload(new Blob(['encrypted']));
  const messages = [oldMessage({ sentAt: 2000 }), oldMessage({ files: [file] })];
  await expect(api.alice.store(chatId, { address, messages })).rejects.toThrow('not_found');
  // The whole request is undone, so nothing remains without its files.
  expect(queryAll(context.database, 'SELECT id FROM messages')).toEqual([]);
  expect(ownsAttachment(context.database, alice.id, file)).toBe(false);
  expect(ownsAttachment(context.database, bob.id, file)).toBe(false);
});

/** A stored message, with everything needed to replace it. */
async function storeOne({ api, chatId }: Awaited<ReturnType<typeof setUp>>) {
  const stored = oldMessage();
  await api.alice.store(chatId, { address, messages: [stored] });
  const { id } = stored;
  const completed = { id, replaces: stored.sealed.slice(0, 43), sealed: sealed(), files: [] };
  const read = async () => (await api.alice.readStored(chatId, { address, ids: [id] }))[0]?.sealed;
  return { id, stored, completed, read };
}

test('nobody can read or complete the messages of somebody else', async () => {
  const app = await setUp();
  const { api, chat, chatId } = app;
  const { id, stored, completed, read } = await storeOne(app);
  const own = await api.bob.createChat({ ...chat, id: createId() });
  const selection = { address, ids: [id] };
  const completion = { address, messages: [completed] };
  await expect(api.bob.readStored(chatId, selection)).rejects.toThrow('not_found');
  await expect(api.bob.complete(chatId, completion)).rejects.toThrow('not_found');
  // Through a chat of their own, the message does not exist.
  expect(await api.bob.readStored(own, selection)).toEqual([]);
  await api.bob.complete(own, completion);
  expect(await read()).toBe(stored.sealed);
});

test('a message is only completed through its own chat', async () => {
  const app = await setUp();
  const { api, chat } = app;
  const { id, stored, completed, read } = await storeOne(app);
  const other = await api.alice.createChat({ ...chat, id: createId(), address: 'joost' });
  expect(await api.alice.readStored(other, { address: 'joost', ids: [id] })).toEqual([]);
  await api.alice.complete(other, { address: 'joost', messages: [completed] });
  expect(await read()).toBe(stored.sealed);
});

test('a message is not completed with the file of somebody else', async () => {
  const app = await setUp();
  const { stored, completed, read } = await storeOne(app);
  const file = await app.api.bob.upload(new Blob(['encrypted']));
  const messages = [{ ...completed, files: [file] }];
  const request = app.api.alice.complete(app.chatId, { address, messages });
  await expect(request).rejects.toThrow('not_found');
  expect(await read()).toBe(stored.sealed);
});

test('a message that changed in the meantime is left alone', async () => {
  const app = await setUp();
  const { completed, read } = await storeOne(app);
  const complete = (changes: object) =>
    app.api.alice.complete(app.chatId, { address, messages: [{ ...completed, ...changes }] });
  await complete({});
  expect(await read()).toBe(completed.sealed);
  const file = await app.api.alice.upload(new Blob(['encrypted']));
  await complete({ sealed: sealed(), files: [file] });
  expect(await read()).toBe(completed.sealed);
  expect(ownsAttachment(app.context.database, app.alice.id, file)).toBe(false);
});

test('messages cannot be put in a chat under another address', async () => {
  const { api, chatId } = await setUp();
  const request = { address: 'joost', messages: [oldMessage()] };
  await expect(api.alice.store(chatId, request)).rejects.toThrow('not_found');
});

test('an existing chat keeps its own name', async () => {
  const { context, alice, api, chat, chatId } = await setUp();
  const again = await api.alice.createChat({ ...chat, id: createId(), sealed: sealed() });
  expect(again).toBe(chatId);
  expect(listChats(context.database, alice.id)[0]?.sealed).toBe(chat.sealed);
});

test('importing needs a linked account', async () => {
  const { context, bob, api, chat } = await setUp();
  deleteSignalAccount(context.database, bob.id);
  await expect(api.bob.createChat({ ...chat, id: createId() })).rejects.toThrow('not_linked');
});

test('refuses content that was not sealed', async () => {
  const { api, chatId } = await setUp();
  const messages = [oldMessage({ sealed: 'Hello, this is readable' })];
  await expect(api.alice.store(chatId, { address, messages })).rejects.toThrow();
});
