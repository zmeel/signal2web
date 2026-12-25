import { afterEach, expect, test, vi } from 'vitest';
import { archiveMessages } from '../../src/lib/server/messaging/archive.ts';
import { listChats, markRead } from '../../src/lib/server/messaging/chats.ts';
import {
  deleteExpiredMessages,
  receiveTimer
} from '../../src/lib/server/messaging/disappearing.ts';
import { listMessages } from '../../src/lib/server/messaging/messages.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { incoming } from './support/incoming.ts';

const start = Date.now();

afterEach(() => vi.restoreAllMocks());

function setClock(seconds: number): void {
  vi.spyOn(Date, 'now').mockReturnValue(start + seconds * 1000);
}

async function setUp() {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  setClock(0);
  const receive = (changes: object) => receiveMessage(context, alice.id, incoming(changes));
  const remainingAfter = async (seconds: number) => {
    setClock(seconds);
    await deleteExpiredMessages(context);
    return listMessages(context.database, alice.id, { size: 9 }).messages.length;
  };
  const chat = () => listChats(context.database, alice.id)[0];
  const read = (until: number) => markRead(context.database, alice.id, chat()?.id ?? '', until);
  return { context, alice, receive, remainingAfter, chat, read };
}

test('the timer of a received message starts when it is read', async () => {
  const { receive, remainingAfter, read } = await setUp();
  await receive({ sentAt: start, expiresIn: 60 });
  expect(await remainingAfter(1000)).toBe(1);
  read(start);
  expect(await remainingAfter(1059)).toBe(1);
  // Reading again must not give it more time.
  read(start);
  expect(await remainingAfter(1060)).toBe(0);
});

test('the timer of a sent message starts at once', async () => {
  const { receive, remainingAfter } = await setUp();
  await receive({ author: undefined, sentAt: start, expiresIn: 60 });
  expect(await remainingAfter(59)).toBe(1);
  expect(await remainingAfter(60)).toBe(0);
});

test('a message that arrives late, in a part that was read, disappears too', async () => {
  const { receive, remainingAfter, read } = await setUp();
  await receive({ sentAt: start });
  read(start);
  await receive({ sentAt: start - 5000, expiresIn: 60 });
  expect(await remainingAfter(60)).toBe(1);
});

test('the archive does not save a message from disappearing', async () => {
  const { context, alice, receive, remainingAfter, chat, read } = await setUp();
  await receive({ sentAt: start, expiresIn: 60 });
  read(start);
  archiveMessages(context, alice.id, [chat()?.latest?.id ?? ''], true);
  expect(await remainingAfter(60)).toBe(0);
});

test('keeps ordinary messages for ever', async () => {
  const { receive, remainingAfter, read } = await setUp();
  await receive({ sentAt: start });
  read(start);
  expect(await remainingAfter(1e9)).toBe(1);
});

test('a chat shows its current timer', async () => {
  const { context, alice, receive, chat } = await setUp();
  await receive({ expiresIn: 60 });
  expect(chat()?.expiresIn).toBe(60);
  receiveTimer(context, alice.id, { chatAddress: 'mira', expiresIn: 3600 });
  expect(chat()?.expiresIn).toBe(3600);
  receiveTimer(context, alice.id, { chatAddress: 'mira', expiresIn: undefined });
  expect(chat()?.expiresIn).toBeNull();
});
