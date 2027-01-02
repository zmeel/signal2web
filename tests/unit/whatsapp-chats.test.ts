import { randomBytes } from 'node:crypto';
import { readdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { removeUser, resetUser } from '../../src/lib/server/accounts/administration.ts';
import { usedStorage } from '../../src/lib/server/messaging/attachments.ts';
import { deleteSignalAccount } from '../../src/lib/server/messaging/signal-accounts.ts';
import { SignalConnections } from '../../src/lib/server/messaging/signal-connections.ts';
import { execute, queryAll } from '../../src/lib/server/storage/database.ts';
import {
  deleteOrphanedWhatsAppFiles,
  deleteUnfinishedWhatsAppChats,
  ownsWhatsAppFile
} from '../../src/lib/server/whatsapp/chats.ts';
import { addTestUser } from './support/accounts.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { connectWhatsApp } from './support/whatsapp.ts';

const sealed = () => randomBytes(100).toString('base64url');

async function setUp(settings?: Record<string, string>) {
  const { context, directory } = createTestApp(settings);
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  const api = {
    alice: connectWhatsApp(context, alice.id),
    bob: connectWhatsApp(context, bob.id)
  };
  const addChat = async (replaces: string | null = null) => {
    const chatId = await api.alice.start();
    const file = await api.alice.upload(chatId, new Blob(['encrypted']));
    await api.alice.save(chatId, { sealed: sealed(), replaces });
    return { chatId, file };
  };
  const filesOnDisk = () => {
    const entries = readdirSync(directory, { recursive: true, withFileTypes: true });
    return entries.filter((one) => one.isFile() && one.parentPath.includes('whatsapp'));
  };
  return { context, directory, alice, bob, api, addChat, filesOnDisk };
}

test('each user has only their own chats and files', async () => {
  const { context, alice, bob, api, addChat } = await setUp();
  const { chatId, file } = await addChat();
  expect(await api.alice.list()).toMatchObject([{ id: chatId, size: 9 }]);
  expect(await api.bob.list()).toEqual([]);
  expect(ownsWhatsAppFile(context.database, alice.id, file)).toBe(true);
  expect(ownsWhatsAppFile(context.database, bob.id, file)).toBe(false);
});

test('nobody can change, replace or delete the chat of somebody else', async () => {
  const { api, addChat, filesOnDisk } = await setUp();
  const { chatId } = await addChat();
  const before = await api.alice.list();
  await expect(api.bob.save(chatId, { sealed: sealed(), replaces: null })).rejects.toThrow(
    'not_found'
  );
  await api.bob.delete(chatId);
  const own = await api.bob.start();
  await api.bob.save(own, { sealed: sealed(), replaces: chatId });
  expect(await api.alice.list()).toEqual(before);
  expect(filesOnDisk()).toHaveLength(1);
});

test('files are only added to an own chat that is not complete yet', async () => {
  const { api, addChat, filesOnDisk } = await setUp();
  const { chatId } = await addChat();
  await expect(api.alice.upload(chatId, new Blob(['more']))).rejects.toThrow('not_found');
  const unfinished = await api.alice.start();
  await expect(api.bob.upload(unfinished, new Blob(['more']))).rejects.toThrow('not_found');
  expect(filesOnDisk()).toHaveLength(1);
});

test('a chat is only visible when it is complete, and replaces the old one then', async () => {
  const { api, addChat, filesOnDisk } = await setUp();
  const old = await addChat();
  const chatId = await api.alice.start();
  await api.alice.upload(chatId, new Blob(['newer']));
  expect((await api.alice.list()).map(({ id }) => id)).toEqual([old.chatId]);
  const update = { sealed: sealed(), replaces: old.chatId };
  await api.alice.save(chatId, update);
  // The browser asks again when the answer got lost.
  await api.alice.save(chatId, update);
  expect((await api.alice.list()).map(({ id }) => id)).toEqual([chatId]);
  expect(filesOnDisk()).toHaveLength(1);
});

test('deleting a chat deletes its files', async () => {
  const { context, api, addChat, filesOnDisk } = await setUp();
  const { chatId } = await addChat();
  await api.alice.delete(chatId);
  expect(filesOnDisk()).toEqual([]);
  expect(queryAll(context.database, 'SELECT id FROM whatsapp_files')).toEqual([]);
});

test('counts for the storage of the user', async () => {
  const { context, alice, api, addChat } = await setUp({ STORAGE_PER_USER_GB: '0.000001' });
  await addChat();
  expect(usedStorage(context.database, alice.id)).toBe(9);
  const chatId = await api.alice.start();
  const large = new Blob([randomBytes(2000)]);
  await expect(api.alice.upload(chatId, large)).rejects.toThrow('storage_full');
});

test('works without a Signal account, and stays when that is unlinked', async () => {
  const { context, api, alice, addChat, filesOnDisk } = await setUp();
  await addChat();
  await new SignalConnections(context).unlink(alice.id);
  await addChat();
  expect(await api.alice.list()).toHaveLength(2);
  expect(filesOnDisk()).toHaveLength(2);
});

test('disappears when an administrator resets or deletes the account', async () => {
  const { context, alice, api, addChat } = await setUp();
  const { database } = context;
  const by = { actorId: addTestUser(database, 'Admin', true).id };
  await addChat();
  resetUser(database, alice.id, by);
  expect(await api.alice.list()).toEqual([]);
  await addChat();
  deleteSignalAccount(database, alice.id);
  removeUser(database, alice.id, by);
  expect(queryAll(database, 'SELECT id FROM whatsapp_files')).toEqual([]);
});

test('cleans up what was never completed', async () => {
  const { context, directory, alice, api, addChat, filesOnDisk } = await setUp();
  const { database } = context;
  const { file } = await addChat();
  const unfinished = await api.alice.start();
  await api.alice.upload(unfinished, new Blob(['half']));
  deleteUnfinishedWhatsAppChats(database);
  expect(queryAll(database, 'SELECT id FROM whatsapp_chats')).toHaveLength(2);
  execute(database, 'UPDATE whatsapp_chats SET touched_at = 1');
  deleteUnfinishedWhatsAppChats(database);
  for (const { parentPath, name } of filesOnDisk()) utimesSync(join(parentPath, name), 1, 1);
  await deleteOrphanedWhatsAppFiles(context);
  expect(filesOnDisk().map(({ name }) => name)).toEqual([file]);
  expect(readdirSync(join(directory, 'whatsapp'))).toEqual([alice.id]);
});

test('refuses details that were not sealed', async () => {
  const { api } = await setUp();
  const chatId = await api.alice.start();
  const save = async () => api.alice.save(chatId, { sealed: 'Readable text', replaces: null });
  await expect(save()).rejects.toThrow();
});
