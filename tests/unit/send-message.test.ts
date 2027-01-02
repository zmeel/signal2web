import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { encodeBytes } from '../../src/lib/server/http/encoding.ts';
import {
  findUpload,
  insertUpload,
  ownsAttachment,
  usedStorage
} from '../../src/lib/server/messaging/attachments.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { encryptToDisk } from '../../src/lib/server/messaging/encrypt-to-disk.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { sendMessage } from '../../src/lib/server/messaging/send-message.ts';
import { createFileKey } from '../../src/lib/server/security/sealing.ts';
import type { MessageToSend } from '../../src/lib/server/signal/gateway.ts';
import { SignalApiError } from '../../src/lib/server/signal/signal-api-error.ts';
import type { OutgoingMessage } from '../../src/lib/shared/messages.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { gatewayWithFiles, incoming } from './support/incoming.ts';
import { readBack } from './support/read-back.ts';

interface Sent {
  readonly accountId: string;
  readonly message: MessageToSend;
  readonly files: Buffer[];
}

/** Remembers what reaches Signal, with the content of the files. */
function recordingGateway() {
  const sent: Sent[] = [];
  const send = async (accountId: string, message: MessageToSend) => {
    const files: Buffer[] = [];
    for (const { content } of message.attachments) {
      files.push(Buffer.concat(await Array.fromAsync(content)));
    }
    sent.push({ accountId, message, files });
    // Later than the received messages, whose invented times run ahead of the clock.
    return Date.now() + 60 * 60 * 1000;
  };
  return { sent, signal: { ...gatewayWithFiles({}).gateway, send } };
}

async function setUp() {
  const { sent, signal } = recordingGateway();
  const context: AppContext = { ...createTestApp().context, signal };
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  const received = incoming({ text: 'Question?' });
  await receiveMessage(context, alice.id, received);
  await receiveMessage(context, bob.id, received);
  const chatId = listChats(context.database, alice.id)[0]?.id ?? '';
  return { context, sent, alice, bob, chatId, received };
}

function draft(changes: Partial<OutgoingMessage> = {}): OutgoingMessage {
  return { address: 'mira', text: 'Answer', quote: null, attachments: [], ...changes };
}

async function upload(context: AppContext, user: LinkedUser, content: Uint8Array<ArrayBuffer>) {
  const source = new Blob([content]).stream();
  const { file, record } = await encryptToDisk(context, user.id, source);
  insertUpload(context.database, record);
  return { ...file, name: 'photo.jpg', contentType: 'image/jpeg', size: content.length };
}

test('a sent message goes to the right contact and is stored for its writer', async () => {
  const { context, sent, alice, bob, chatId } = await setUp();
  await sendMessage(context, alice.id, chatId, draft());
  expect(sent).toMatchObject([
    { accountId: alice.accountId, message: { chatAddress: 'mira', text: 'Answer' } }
  ]);
  const { messages } = await readBack(context, alice);
  expect(messages[0]).toMatchObject({ text: 'Answer' });
  expect(messages[0]).not.toHaveProperty('author');
  expect((await readBack(context, bob)).messages).toHaveLength(1);
});

test('refuses the chat of another user, and an address that is not of the chat', async () => {
  const { context, sent, alice, bob, chatId } = await setUp();
  await expect(sendMessage(context, bob.id, chatId, draft())).rejects.toThrow('not_found');
  const misdirected = draft({ address: 'somebody-else' });
  await expect(sendMessage(context, alice.id, chatId, misdirected)).rejects.toThrow('not_found');
  expect(sent).toEqual([]);
});

test('a reply points at the original message', async () => {
  const { context, sent, alice, chatId, received } = await setUp();
  const quote = { author: 'mira', name: 'Mira', sentAt: received.sentAt, text: 'Question?' };
  await sendMessage(context, alice.id, chatId, draft({ quote }));
  expect(sent[0]?.message.quote).toMatchObject({ author: 'mira', sentAt: received.sentAt });
  const [reply, original] = (await readBack(context, alice)).messages;
  expect(reply?.quote).toMatchObject({ messageId: original?.messageId, text: 'Question?' });
});

test('refuses a reply to a message that does not exist', async () => {
  const { context, sent, alice, chatId } = await setUp();
  const quote = { author: 'mira', name: 'Mira', sentAt: 1, text: 'Never said' };
  const message = draft({ quote });
  await expect(sendMessage(context, alice.id, chatId, message)).rejects.toThrow('not_found');
  expect(sent).toEqual([]);
});

test.each([0, 200_000])('delivers a file of %i bytes unchanged', async (size) => {
  const { context, sent, alice, chatId } = await setUp();
  const content = randomBytes(size);
  const attachment = await upload(context, alice, content);
  await sendMessage(context, alice.id, chatId, draft({ text: '', attachments: [attachment] }));
  expect(sent[0]?.files[0]?.equals(content)).toBe(true);
  expect(ownsAttachment(context.database, alice.id, attachment.id)).toBe(true);
  expect(findUpload(context.database, alice.id, attachment.id)).toBeUndefined();
});

test('refuses the uploaded file of another user', async () => {
  const { context, sent, alice, bob, chatId } = await setUp();
  const attachments = [await upload(context, bob, randomBytes(10))];
  const message = draft({ attachments });
  await expect(sendMessage(context, alice.id, chatId, message)).rejects.toThrow('not_found');
  expect(sent).toEqual([]);
});

test('stores nothing when sending fails', async () => {
  const { context, alice, chatId } = await setUp();
  const attachment = await upload(context, alice, randomBytes(10));
  // With the wrong key, the file cannot be opened for sending.
  const attachments = [{ ...attachment, key: encodeBytes(createFileKey()) }];
  const message = draft({ attachments });
  await expect(sendMessage(context, alice.id, chatId, message)).rejects.toThrow('send_failed');
  expect((await readBack(context, alice)).messages).toHaveLength(1);
  expect(ownsAttachment(context.database, alice.id, attachment.id)).toBe(false);
});

test('says so when Signal cannot be reached', async () => {
  const { context, alice, chatId } = await setUp();
  context.signal.send = async () => {
    throw new SignalApiError('unavailable');
  };
  const message = { address: 'mira', text: 'Hi', quote: null, attachments: [] };
  const attempt = sendMessage(context, alice.id, chatId, message);
  await expect(attempt).rejects.toThrow('signal_unavailable');
});

test('files that wait to be sent count towards the storage limit', async () => {
  const { context, alice, bob } = await setUp();
  await upload(context, alice, randomBytes(5000));
  expect(usedStorage(context.database, alice.id)).toBeGreaterThan(5000);
  expect(usedStorage(context.database, bob.id)).toBe(0);
});

test('files that are stored at the same time cannot exceed the limit together', async () => {
  // About ten kilobytes, which leaves room for one of the files.
  const { context } = createTestApp({ STORAGE_PER_USER_GB: '0.00001' });
  const alice = await addLinkedUser(context, 'Alice');
  const attempts = Array.from({ length: 5 }, () => upload(context, alice, new Uint8Array(6000)));
  const results = await Promise.allSettled(attempts);
  expect(results.filter(({ status }) => status === 'fulfilled').length).toBeLessThanOrEqual(1);
  // Failed attempts do not take up any space afterwards.
  if (usedStorage(context.database, alice.id) === 0) {
    await upload(context, alice, new Uint8Array(6000));
  }
  expect(usedStorage(context.database, alice.id)).toBeGreaterThan(6000);
});
