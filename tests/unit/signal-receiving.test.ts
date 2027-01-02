import { expect, test, vi } from 'vitest';
import {
  contact,
  from,
  hikers,
  joost,
  mira,
  own,
  startReceiving
} from './support/signal-service.ts';

const direct = { kind: 'direct', address: mira.aci, title: 'Mira' };
const miraPerson = { address: mira.aci, name: 'Mira' };
const inHikers = { groupInfo: { groupId: 'aGlrZXJz', groupName: 'Weekend hikers' } };

test('translates an ordinary message', async () => {
  const { receive } = await startReceiving();
  const dataMessage = { timestamp: 1000, message: 'Hi!', expiresInSeconds: 60 };
  const [event] = await receive(from(mira, 'Mira', { dataMessage }));
  const message = { sentAt: 1000, text: 'Hi!', attachments: [], expiresIn: 60 };
  expect(event).toEqual({
    type: 'message',
    message: { ...message, chat: direct, author: miraPerson }
  });
});

test('translates a group message with a quote and a mention', async () => {
  const { receive } = await startReceiving();
  const quote = { id: 900, authorUuid: own.aci, authorNumber: own.number, text: 'Who comes?' };
  const mentions = [{ uuid: joost.aci, number: null, start: 4, length: 1 }];
  const text = 'Ask \uFFFC about it';
  const dataMessage = { timestamp: 1000, message: text, mentions, quote, ...inHikers };
  const [event] = await receive(from(mira, 'Mira', { dataMessage }));
  expect(event).toMatchObject({
    message: {
      chat: { kind: 'group', address: hikers, title: 'Weekend hikers' },
      text: 'Ask @Joost about it',
      quote: { author: undefined, sentAt: 900, text: 'Who comes?' }
    }
  });
});

test('messages that the user sent elsewhere appear as their own', async () => {
  const { receive } = await startReceiving();
  const sentMessage = { timestamp: 1000, message: 'From my phone', destinationUuid: mira.aci };
  const [event] = await receive(from(own, 'Me', { syncMessage: { sentMessage } }));
  expect(event).toMatchObject({ message: { chat: direct, text: 'From my phone' } });
  expect(event).toHaveProperty('message.author', undefined);
  const note = { ...sentMessage, destinationUuid: own.aci };
  const [second] = await receive(from(own, 'Me', { syncMessage: { sentMessage: note } }));
  expect(second).toMatchObject({ message: { chat: { title: 'Note to Self' } } });
});

test('translates reactions, deletions and timers', async () => {
  const { receive } = await startReceiving();
  const target = { targetAuthorUuid: own.aci, targetSentTimestamp: 900 };
  const reaction = { emoji: '👍', isRemove: false, ...target };
  const kinds: [object, object][] = [
    [{ reaction }, { type: 'reaction', reaction: { target: { sentAt: 900 }, emoji: '👍' } }],
    [{ remoteDelete: { targetTimestamp: 900 } }, { type: 'deletion', deletion: { sentAt: 900 } }],
    [{ isExpirationUpdate: true, expiresInSeconds: 30 }, { timer: { expiresIn: 30 } }]
  ];
  for (const [content, expected] of kinds) {
    const dataMessage = { timestamp: 1000, ...content };
    expect(await receive(from(mira, 'Mira', { dataMessage }))).toMatchObject([expected]);
  }
});

test('translates edits', async () => {
  const { receive } = await startReceiving();
  const edited = { timestamp: 1100, message: 'Corrected' };
  const editMessage = { targetSentTimestamp: 1000, dataMessage: edited };
  const edit = { target: { author: mira.aci, sentAt: 1000 }, editedAt: 1100, text: 'Corrected' };
  const chatAddress = mira.aci;
  expect(await receive(from(mira, 'Mira', { editMessage }))).toEqual([
    { type: 'edit', edit: { chatAddress, ...edit } }
  ]);
});

test('an administrator deletes the message of another member', async () => {
  const { receive } = await startReceiving();
  const adminDelete = { targetAuthorUuid: joost.aci, targetTimestamp: 900 };
  const dataMessage = { timestamp: 1000, adminDelete, ...inHikers };
  const [event] = await receive(from(mira, 'Mira', { dataMessage }));
  const author = { address: joost.aci, name: 'Joost' };
  expect(event).toEqual({
    type: 'deletion',
    deletion: { chatAddress: hikers, author, sentAt: 900 }
  });
});

test('names the chats in which a message read elsewhere can be', async () => {
  const { receive } = await startReceiving();
  const readMessages = [{ senderUuid: mira.aci, timestamp: 900 }];
  const [event] = await receive(from(own, 'Me', { syncMessage: { readMessages } }));
  const read = { author: mira.aci, sentAt: 900, chatAddresses: [mira.aci, hikers] };
  expect(event).toEqual({ type: 'read', read });
});

test('reports a changed identity', async () => {
  const { receive } = await startReceiving();
  const exception = { type: 'UntrustedIdentityException', message: 'private details' };
  const [event] = await receive(from(mira, 'Mira', {}), { exception });
  expect(event).toEqual({ type: 'identity', person: miraPerson });
});

test('says what it cannot show, and deletes pictures that may be seen once', async () => {
  const { api, receive } = await startReceiving();
  api.files.set('once.jpg', new Uint8Array(3));
  const attachments = [{ id: 'once.jpg', contentType: 'image/jpeg', size: 3 }];
  const viewOnce = { timestamp: 1000, viewOnce: true, attachments };
  const [first] = await receive(from(mira, 'Mira', { dataMessage: viewOnce }));
  expect(first).toMatchObject({ message: { notice: 'view_once', attachments: [] } });
  await vi.waitFor(() => expect(api.files.size).toBe(0));
  const sticker = { timestamp: 1001, sticker: { packId: 'pack', stickerId: 1 } };
  const [second] = await receive(from(mira, 'Mira', { dataMessage: sticker }));
  expect(second).toMatchObject({ message: { notice: 'sticker' } });
});

test('ignores broken reports, other accounts and messages without content', async () => {
  const { api, events, receive } = await startReceiving();
  const dataMessage = { timestamp: 1000, message: 'For someone else' };
  api.deliver(own.number, from(mira, 'Mira', { dataMessage }), { account: joost.number });
  api.deliver(own.number, from(mira, 'Mira', { dataMessage: { timestamp: 'broken' } }));
  api.deliver(own.number, from(mira, 'Mira', { dataMessage: { timestamp: 1000 } }));
  api.deliver(own.number, from(mira, 'Mira', { typingMessage: { action: 'STARTED' } }));
  await receive(from(mira, 'Mira', { dataMessage: { timestamp: 1001, message: 'Real' } }));
  expect(events).toHaveLength(1);
});

test('passes on a name that becomes known after the message', async () => {
  const { api, receive } = await startReceiving({ contacts: [] });
  const sentMessage = { timestamp: 1000, message: 'Hi', destinationUuid: mira.aci };
  const [message] = await receive(from(own, 'Me', { syncMessage: { sentMessage } }));
  expect(message).toMatchObject({ message: { chat: { title: 'Unknown contact' } } });
  api.contacts = [contact(mira, 'Mira')];
  const events = await receive(from(own, 'Me', { syncMessage: { type: 'CONTACTS_SYNC' } }));
  expect(events).toEqual([{ type: 'names', contacts: [direct] }]);
});

test('connects again after an interruption', async () => {
  const { api, receive } = await startReceiving();
  api.disconnect(own.number);
  await vi.waitFor(() => expect(api.isListening(own.number)).toBe(false));
  await vi.waitFor(() => expect(api.isListening(own.number)).toBe(true), { timeout: 4000 });
  const dataMessage = { timestamp: 1000, message: 'Back' };
  expect(await receive(from(mira, 'Mira', { dataMessage }))).toHaveLength(1);
});

test('gives everything that arrived before it stops', async () => {
  const { api, events, stop } = await startReceiving();
  for (let index = 1; index <= 50; index += 1) {
    const dataMessage = { timestamp: index, message: `Message ${index}` };
    api.deliver(own.number, from(mira, 'Mira', { dataMessage }));
  }
  await stop();
  const texts = events.map((event) => event.type === 'message' && event.message.text);
  expect(texts).toEqual(Array.from({ length: 50 }, (_, index) => `Message ${index + 1}`));
});

test('translates receipts, which can be about any chat', async () => {
  const { receive } = await startReceiving();
  const none = { isDelivery: false, isRead: false, isViewed: false };
  const about = { person: miraPerson, at: 2000, sentAts: [900, 950] };
  const chatAddresses = [mira.aci, hikers];
  for (const [kind, isRead] of [
    ['isDelivery', false],
    ['isRead', true],
    ['isViewed', true]
  ] as const) {
    const receiptMessage = { ...none, [kind]: true, when: 2000, timestamps: [900, 950] };
    expect(await receive(from(mira, 'Mira', { receiptMessage }))).toEqual([
      { type: 'receipt', receipt: { ...about, isRead, chatAddresses } }
    ]);
  }
});
