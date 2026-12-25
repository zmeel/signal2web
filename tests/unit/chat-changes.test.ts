import { expect, test, vi } from 'vitest';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { acceptIdentity, receiveNewIdentity } from '../../src/lib/server/messaging/identity.ts';
import { readChat, receiveRead } from '../../src/lib/server/messaging/read.ts';
import { receiveEdit } from '../../src/lib/server/messaging/receive-edit.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { receiveDeletion } from '../../src/lib/server/messaging/remote-deletion.ts';
import { receiveNames } from '../../src/lib/server/messaging/save-chat.ts';
import { sendMessage } from '../../src/lib/server/messaging/send-message.ts';
import { listContacts, startChat } from '../../src/lib/server/messaging/start-chat.ts';
import { SignalApiError } from '../../src/lib/server/signal/signal-api-error.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { gatewayWithFiles, incoming } from './support/incoming.ts';
import { readBack } from './support/read-back.ts';

async function setUp() {
  const app = createTestApp();
  const { gateway } = gatewayWithFiles({});
  const signal = {
    ...gateway,
    send: vi.fn(gateway.send),
    confirmRead: vi.fn(gateway.confirmRead),
    acceptIdentity: vi.fn(gateway.acceptIdentity),
    listContacts: vi.fn(gateway.listContacts)
  };
  const context: AppContext = { ...app.context, signal };
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  return { context, signal, alice, bob };
}

async function onlyChat(context: AppContext, user: LinkedUser) {
  const { chats } = await readBack(context, user);
  expect(chats).toHaveLength(1);
  return chats[0] as (typeof chats)[number];
}

const mira = 'mira';

test('an edit replaces the text, and later changes still find the message', async () => {
  const { context, alice } = await setUp();
  const message = incoming({ text: 'Tpyo' });
  await receiveMessage(context, alice.id, message);
  const edit = { chatAddress: mira, editedAt: message.sentAt + 10, text: 'Typo' };
  receiveEdit(context, alice.id, { ...edit, target: { author: mira, sentAt: message.sentAt } });
  // Signal refers to an edited message by the time of the last edit.
  const again = { ...edit, editedAt: message.sentAt + 20, text: 'Typo.' };
  receiveEdit(context, alice.id, { ...again, target: { author: mira, sentAt: edit.editedAt } });
  const { messages } = await readBack(context, alice);
  expect(messages).toMatchObject([{ text: 'Typo.', isEdited: true, sentAt: message.sentAt }]);
  const deletion = { chatAddress: mira, author: { address: mira, name: 'Mira' } };
  await receiveDeletion(context, alice.id, { ...deletion, sentAt: again.editedAt });
  const afterwards = await readBack(context, alice);
  expect(afterwards.messages).toMatchObject([{ text: '', isDeleted: true, isEdited: false }]);
});

test('nobody can edit the message of someone else', async () => {
  const { context, alice, bob } = await setUp();
  const message = incoming({ text: 'Original' });
  await receiveMessage(context, alice.id, message);
  const edit = { chatAddress: mira, editedAt: message.sentAt + 10, text: 'Forged' };
  const target = { author: mira, sentAt: message.sentAt };
  receiveEdit(context, alice.id, { ...edit, target: { ...target, author: 'joost' } });
  receiveEdit(context, bob.id, { ...edit, target });
  expect((await readBack(context, alice)).messages).toMatchObject([{ text: 'Original' }]);
  expect(queryAll(context.database, 'SELECT * FROM message_edits')).toEqual([]);
});

test('reading here is passed on, but only for messages in that chat', async () => {
  const { context, signal, alice, bob } = await setUp();
  const message = incoming();
  await receiveMessage(context, alice.id, message);
  const { chatId } = await onlyChat(context, alice);
  const real = { author: mira, sentAt: message.sentAt };
  const mark = { address: mira, until: message.sentAt, messages: [real, { ...real, sentAt: 1 }] };
  expect(() => readChat(context, bob.id, chatId, mark)).toThrow('not_found');
  readChat(context, alice.id, chatId, mark);
  expect(await onlyChat(context, alice)).toMatchObject({ unread: 0 });
  await vi.waitFor(() =>
    expect(signal.confirmRead.mock.calls).toEqual([[alice.accountId, [real]]])
  );
});

test('reading on the phone marks the chat as read here', async () => {
  const { context, alice, bob } = await setUp();
  const message = incoming();
  for (const { id } of [alice, bob]) await receiveMessage(context, id, message);
  const read = { author: mira, sentAt: message.sentAt, chatAddresses: ['group.other', mira] };
  receiveRead(context, alice.id, read);
  expect(await onlyChat(context, alice)).toMatchObject({ unread: 0 });
  expect(await onlyChat(context, bob)).toMatchObject({ unread: 1 });
});

test('a changed safety number shows until the user accepts it', async () => {
  const { context, signal, alice, bob } = await setUp();
  receiveNewIdentity(context, alice.id, { address: mira, name: 'Mira' });
  const { chatId, ...chat } = await onlyChat(context, alice);
  expect(chat).toMatchObject({ hasNewIdentity: true, title: 'Mira' });
  await expect(acceptIdentity(context, bob.id, chatId, mira)).rejects.toThrow('not_found');
  expect(signal.acceptIdentity).not.toHaveBeenCalled();
  await acceptIdentity(context, alice.id, chatId, mira);
  expect(signal.acceptIdentity).toHaveBeenCalledWith(alice.accountId, mira);
  expect(await onlyChat(context, alice)).toMatchObject({ hasNewIdentity: false });
});

test('a message refused because of a new safety number points it out', async () => {
  const { context, signal, alice } = await setUp();
  await receiveMessage(context, alice.id, incoming());
  const { chatId } = await onlyChat(context, alice);
  signal.send.mockRejectedValue(new SignalApiError('untrusted_identity'));
  const message = { address: mira, text: 'Hi', quote: null, attachments: [] };
  const sending = sendMessage(context, alice.id, chatId, message);
  await expect(sending).rejects.toThrow('identity_changed');
  expect(await onlyChat(context, alice)).toMatchObject({ hasNewIdentity: true });
});

test('a name that becomes known later replaces the placeholder, but never the reverse', async () => {
  const { context, alice, bob } = await setUp();
  const unknown = { kind: 'direct', address: mira, title: 'Unknown contact' } as const;
  await receiveMessage(context, alice.id, incoming({ chat: unknown }));
  const known = { ...unknown, title: 'Mira' };
  const names = [known, { ...known, address: 'joost', title: 'Joost' }];
  for (const { id } of [alice, bob]) receiveNames(context, id, names);
  expect(await onlyChat(context, alice)).toMatchObject({ title: 'Mira', unread: 1 });
  expect((await readBack(context, bob)).chats).toEqual([]);
  await receiveMessage(context, alice.id, incoming({ chat: unknown }));
  expect(await onlyChat(context, alice)).toMatchObject({ title: 'Mira', unread: 2 });
});

test('a chat can only be started with a contact of the user', async () => {
  const { context, signal, alice } = await setUp();
  const contact = { kind: 'direct', address: mira, title: 'Mira' } as const;
  signal.listContacts.mockResolvedValue({ contacts: [contact], isComplete: true });
  await expect(startChat(context, alice.id, 'stranger')).rejects.toThrow('not_found');
  const chatId = await startChat(context, alice.id, mira);
  expect(await startChat(context, alice.id, mira)).toBe(chatId);
  expect(await onlyChat(context, alice)).toMatchObject({ chatId, ...contact });
  const { context: other } = createTestApp();
  await expect(listContacts(other, alice.id)).rejects.toThrow('not_linked');
});
