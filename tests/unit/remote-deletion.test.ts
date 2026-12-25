import { randomBytes } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { receiveReaction } from '../../src/lib/server/messaging/react.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import {
  deleteForEveryone,
  receiveDeletion
} from '../../src/lib/server/messaging/remote-deletion.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { gatewayWithFiles, incoming, incomingFile } from './support/incoming.ts';
import { readBack } from './support/read-back.ts';

const mira = { address: 'mira', name: 'Mira Test' };
const joost = { address: 'joost', name: 'Joost Test' };

async function setUp() {
  const app = createTestApp();
  const requests: unknown[][] = [];
  const signal = {
    ...gatewayWithFiles({ file: randomBytes(100) }).gateway,
    deleteForEveryone: async (...request: unknown[]) => void requests.push(request)
  };
  const context = { ...app.context, signal };
  const [alice, bob] = [await addLinkedUser(context, 'Alice'), await addLinkedUser(context, 'Bob')];
  const message = incoming({ text: 'Secret', attachments: [incomingFile()] });
  await receiveMessage(context, alice.id, message);
  await receiveMessage(context, bob.id, message);
  const chatId = listChats(context.database, alice.id)[0]?.id ?? '';
  return { ...app, context, requests, alice, bob, chatId, message };
}

test('a message that its author deletes for everyone leaves only a note', async () => {
  const { context, directory, alice, bob, message } = await setUp();
  const { sentAt } = message;
  const target = { author: 'mira', sentAt };
  const reaction = { chatAddress: 'mira', author: joost, target, emoji: '👍', isRemoved: false };
  receiveReaction(context, alice.id, reaction);
  await receiveDeletion(context, alice.id, { chatAddress: 'mira', author: mira, sentAt });
  const [note] = (await readBack(context, alice)).messages;
  expect(note).toMatchObject({ text: '', attachments: [], reactions: [], isDeleted: true, sentAt });
  expect(note?.author).toEqual(mira);
  expect(readdirSync(join(directory, 'attachments', alice.id))).toEqual([]);
  expect((await readBack(context, bob)).messages[0]?.text).toBe('Secret');
});

test('nobody can delete the message of someone else for everyone', async () => {
  const { context, alice, message } = await setUp();
  const { sentAt } = message;
  await receiveDeletion(context, alice.id, { chatAddress: 'mira', author: joost, sentAt });
  await receiveDeletion(context, alice.id, { chatAddress: 'mira', author: undefined, sentAt });
  expect((await readBack(context, alice)).messages[0]?.text).toBe('Secret');
});

test('a user deletes their own recent message for everyone', async () => {
  const { context, requests, alice, chatId } = await setUp();
  const sentAt = Date.now();
  await receiveMessage(context, alice.id, incoming({ author: undefined, sentAt }));
  await deleteForEveryone(context, alice.id, chatId, { address: 'mira', sentAt });
  expect(requests).toEqual([[alice.accountId, 'mira', sentAt]]);
  const { messages } = await readBack(context, alice);
  expect(messages.find((one) => one.sentAt === sentAt)?.isDeleted).toBe(true);
});

test('refuses messages that are old, received, or of another user', async () => {
  const { context, requests, alice, bob, chatId, message } = await setUp();
  const sentAt = Date.now() - 25 * 60 * 60 * 1000;
  await receiveMessage(context, alice.id, incoming({ author: undefined, sentAt }));
  const attempt = (userId: string, at: number) =>
    deleteForEveryone(context, userId, chatId, { address: 'mira', sentAt: at });
  await expect(attempt(alice.id, sentAt)).rejects.toThrow('too_late');
  await expect(attempt(alice.id, message.sentAt)).rejects.toThrow('not_found');
  await expect(attempt(bob.id, sentAt)).rejects.toThrow('not_found');
  expect(requests).toEqual([]);
});

test('keeps the message when Signal refuses to delete it', async () => {
  const { context, alice, chatId } = await setUp();
  const sentAt = Date.now();
  await receiveMessage(context, alice.id, incoming({ author: undefined, sentAt, text: 'Mine' }));
  const refuse = () => Promise.reject(new Error('refused'));
  const signal = { ...context.signal, deleteForEveryone: refuse };
  const request = { address: 'mira', sentAt };
  const attempt = deleteForEveryone({ ...context, signal }, alice.id, chatId, request);
  await expect(attempt).rejects.toThrow('send_failed');
  const { messages } = await readBack(context, alice);
  expect(messages.find((one) => one.sentAt === sentAt)?.text).toBe('Mine');
});
