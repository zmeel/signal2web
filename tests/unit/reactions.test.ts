import { expect, test } from 'vitest';
import { listChats, markRead } from '../../src/lib/server/messaging/chats.ts';
import { receiveReaction, sendReaction } from '../../src/lib/server/messaging/react.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { incoming } from './support/incoming.ts';
import { readBack } from './support/read-back.ts';

const joost = { address: 'joost', name: 'Joost Test' };

async function setUp() {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  const message = incoming();
  await receiveMessage(context, alice.id, message);
  await receiveMessage(context, bob.id, message);
  const target = { author: 'mira', sentAt: message.sentAt };
  const reaction = { chatAddress: 'mira', author: joost, target, emoji: '👍', isRemoved: false };
  const reactionsOf = async (user: typeof alice) =>
    (await readBack(context, user)).messages[0]?.reactions;
  return { context, alice, bob, message, target, reaction, reactionsOf };
}

test('a person has one reaction, which can be replaced and taken back', async () => {
  const { context, alice, reaction, reactionsOf } = await setUp();
  receiveReaction(context, alice.id, reaction);
  receiveReaction(context, alice.id, { ...reaction, emoji: '🎉' });
  expect(await reactionsOf(alice)).toMatchObject([{ emoji: '🎉', author: joost }]);
  receiveReaction(context, alice.id, { ...reaction, isRemoved: true });
  expect(await reactionsOf(alice)).toEqual([]);
});

test('a reaction reaches only its own user', async () => {
  const { context, alice, bob, reaction, reactionsOf } = await setUp();
  receiveReaction(context, alice.id, reaction);
  expect(await reactionsOf(alice)).toHaveLength(1);
  expect(await reactionsOf(bob)).toEqual([]);
});

test('ignores a reaction to an unknown message', async () => {
  const { context, alice, reaction } = await setUp();
  receiveReaction(context, alice.id, { ...reaction, target: { author: 'mira', sentAt: 1 } });
  expect(queryAll(context.database, 'SELECT 1 FROM reactions')).toEqual([]);
});

test('a user can react, but not in the chat of another user', async () => {
  const { context, alice, bob, target, reactionsOf } = await setUp();
  const chatId = listChats(context.database, alice.id)[0]?.id ?? '';
  const reaction = { address: 'mira', target, emoji: '❤️', isRemoved: false };
  await expect(sendReaction(context, bob.id, chatId, reaction)).rejects.toThrow('not_found');
  await sendReaction(context, alice.id, chatId, reaction);
  expect(await reactionsOf(alice)).toMatchObject([{ emoji: '❤️' }]);
  expect(await reactionsOf(bob)).toEqual([]);
});

test('counts unread messages until they are read', async () => {
  const { context, alice, bob, message } = await setUp();
  const { database } = context;
  const later = incoming();
  await receiveMessage(context, alice.id, later);
  const chat = () => listChats(database, alice.id)[0];
  expect(chat()?.unread).toBe(2);
  markRead(database, alice.id, chat()?.id ?? '', message.sentAt);
  expect(chat()?.unread).toBe(1);
  markRead(database, bob.id, chat()?.id ?? '', later.sentAt);
  expect(chat()?.unread).toBe(1);
  markRead(database, alice.id, chat()?.id ?? '', later.sentAt);
  markRead(database, alice.id, chat()?.id ?? '', message.sentAt);
  expect(chat()?.unread).toBe(0);
});

test('answering from another device marks the chat as read', async () => {
  const { context, alice } = await setUp();
  await receiveMessage(context, alice.id, incoming({ author: undefined }));
  expect(listChats(context.database, alice.id)[0]?.unread).toBe(0);
});
