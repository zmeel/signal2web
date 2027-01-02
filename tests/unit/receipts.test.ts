import { expect, test, vi } from 'vitest';
import { openSealed } from '../../src/lib/client/messages/open-sealed.ts';
import { describeReceipts } from '../../src/lib/client/messages/receipts.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { receiveReceipt } from '../../src/lib/server/messaging/receive-receipt.ts';
import { listReceipts } from '../../src/lib/server/messaging/receipts.ts';
import { receiveDeletion } from '../../src/lib/server/messaging/remote-deletion.ts';
import { sendMessage } from '../../src/lib/server/messaging/send-message.ts';
import type { IncomingReceipt } from '../../src/lib/server/signal/gateway.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import type { ReceiptContent } from '../../src/lib/shared/messages.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { first } from './support/first.ts';
import { incoming } from './support/incoming.ts';
import { readBack } from './support/read-back.ts';

const mira = { address: 'mira', name: 'Mira Test' };
const joost = { address: 'joost', name: 'Joost Test' };
const group = { kind: 'group', address: 'group.hikers', title: 'Hikers' } as const;

async function setUp() {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  return { context, alice, bob };
}

function receipt(sentAt: number, changes: Partial<IncomingReceipt> = {}): IncomingReceipt {
  const person = changes.person ?? mira;
  const chatAddresses = [person.address, group.address];
  return { person, isRead: false, at: sentAt + 1000, sentAts: [sentAt], chatAddresses, ...changes };
}

async function newest(context: AppContext, user: LinkedUser) {
  return first((await readBack(context, user)).messages);
}

async function peopleOf(context: AppContext, user: LinkedUser) {
  const { messageId } = await newest(context, user);
  const sealed = listReceipts(context.database, user.id, messageId);
  return Promise.all(sealed.map((one) => openSealed<ReceiptContent>(one, user.keyPair)));
}

test('follows a message from sent to read, and never back', async () => {
  const { context, alice } = await setUp();
  const message = incoming({ author: undefined });
  await receiveMessage(context, alice.id, message);
  const counts = async () => (await newest(context, alice)).receipts;
  expect(await counts()).toEqual({ received: 0, read: 0 });
  receiveReceipt(context, alice.id, receipt(message.sentAt));
  expect(await counts()).toEqual({ received: 1, read: 0 });
  receiveReceipt(context, alice.id, receipt(message.sentAt, { isRead: true, at: 5 }));
  receiveReceipt(context, alice.id, receipt(message.sentAt, { at: 6 }));
  expect(await counts()).toEqual({ received: 1, read: 1 });
  expect(await peopleOf(context, alice)).toMatchObject([{ person: mira, isRead: true, at: 5 }]);
});

test('counts the people of a group', async () => {
  const { context, alice } = await setUp();
  const messages = [1, 2].map(() => incoming({ author: undefined, chat: group }));
  for (const message of messages) await receiveMessage(context, alice.id, message);
  const sentAts = messages.map(({ sentAt }) => sentAt);
  receiveReceipt(context, alice.id, receipt(0, { sentAts, isRead: true }));
  receiveReceipt(context, alice.id, receipt(0, { sentAts, person: joost }));
  const { messages: stored } = await readBack(context, alice);
  const counts = { received: 2, read: 1 };
  expect(stored.map(({ receipts }) => receipts)).toEqual([counts, counts]);
});

test('a receipt can arrive before the message itself', async () => {
  const { context, alice, bob } = await setUp();
  const message = incoming({ author: undefined, chat: group });
  receiveReceipt(context, alice.id, receipt(message.sentAt));
  for (const user of [alice, bob]) await receiveMessage(context, user.id, message);
  expect((await newest(context, alice)).receipts).toEqual({ received: 1, read: 0 });
  expect((await newest(context, bob)).receipts).toEqual({ received: 0, read: 0 });
});

test('a receipt that waits too long is forgotten', async () => {
  const { context, alice } = await setUp();
  vi.useFakeTimers({ toFake: ['Date'] });
  const message = incoming({ author: undefined });
  receiveReceipt(context, alice.id, receipt(message.sentAt));
  vi.advanceTimersByTime(11 * 60 * 1000);
  // Looking is not enough to remember it longer.
  receiveReceipt(context, alice.id, receipt(1));
  await receiveMessage(context, alice.id, message);
  vi.useRealTimers();
  expect((await newest(context, alice)).receipts).toEqual({ received: 0, read: 0 });
});

test('a message that is sent here is followed too', async () => {
  const { context, alice } = await setUp();
  await receiveMessage(context, alice.id, incoming());
  const { id } = first(listChats(context.database, alice.id));
  context.signal.send = async () => 9_000_000_000_000;
  await sendMessage(context, alice.id, id, {
    address: 'mira',
    text: 'Hi',
    quote: null,
    attachments: []
  });
  receiveReceipt(context, alice.id, receipt(9_000_000_000_000, { isRead: true }));
  expect(await newest(context, alice)).toMatchObject({ text: 'Hi', receipts: { read: 1 } });
});

test('receipts are only about messages of the user, and reach no other user', async () => {
  const { context, alice, bob } = await setUp();
  const message = incoming({ author: undefined });
  for (const user of [alice, bob]) await receiveMessage(context, user.id, message);
  receiveReceipt(context, alice.id, receipt(message.sentAt));
  expect((await newest(context, bob)).receipts).toEqual({ received: 0, read: 0 });
  const { messageId } = await newest(context, alice);
  expect(listReceipts(context.database, bob.id, messageId)).toEqual([]);
  const received = incoming();
  await receiveMessage(context, alice.id, received);
  receiveReceipt(context, alice.id, receipt(received.sentAt));
  expect((await newest(context, alice)).receipts).toBeNull();
});

test('deleting a message for everyone removes who read it', async () => {
  const { context, alice } = await setUp();
  const message = incoming({ author: undefined });
  await receiveMessage(context, alice.id, message);
  receiveReceipt(context, alice.id, receipt(message.sentAt));
  const deletion = { chatAddress: 'mira', author: undefined, sentAt: message.sentAt };
  await receiveDeletion(context, alice.id, deletion);
  expect((await newest(context, alice)).receipts).toBeNull();
  expect(queryAll(context.database, 'SELECT 1 FROM receipts')).toEqual([]);
});

test('says in words how far a message got', () => {
  const texts = [
    [0, 0, 'Sent'],
    [1, 0, 'Delivered'],
    [1, 1, 'Read'],
    [4, 0, 'Delivered to 4'],
    [4, 3, 'Read by 3 of 4']
  ] as const;
  for (const [received, read, text] of texts) {
    expect(describeReceipts({ received, read })).toBe(text);
  }
});
