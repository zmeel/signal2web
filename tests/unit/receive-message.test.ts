import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { decryptFile } from '../../src/lib/client/messages/attachments.ts';
import { openChat, openMessage } from '../../src/lib/client/messages/open-sealed.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { listMessages } from '../../src/lib/server/messaging/messages.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { encodeBytes } from '../../src/lib/server/http/encoding.ts';
import { createFileKey, encryptFile } from '../../src/lib/server/security/sealing.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { gatewayWithFiles, incoming, incomingFile } from './support/incoming.ts';

async function readBack({ database }: AppContext, { id, keyPair }: LinkedUser) {
  const chats = await Promise.all(listChats(database, id).map((chat) => openChat(chat, keyPair)));
  const sealed = chats.flatMap(({ chatId }) => listMessages(database, id, chatId).messages);
  return { chats, messages: await Promise.all(sealed.map((one) => openMessage(one, keyPair))) };
}

/** Everything the app wrote to disk, as one searchable text. */
function readDisk(directory: string): string {
  const paths = readdirSync(directory, { recursive: true, encoding: 'utf8' });
  const files = paths
    .map((path) => join(directory, path))
    .filter((path) => statSync(path).isFile());
  return files.map((path) => readFileSync(path, 'latin1')).join('\n');
}

test('the owner can open a stored message', async () => {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  await receiveMessage(context, alice.id, incoming({ text: 'Grüße 👋' }));
  const { chats, messages } = await readBack(context, alice);
  expect(chats).toMatchObject([{ title: 'Mira Test', address: 'mira', kind: 'direct' }]);
  expect(messages).toMatchObject([{ text: 'Grüße 👋', authorName: 'Mira Test' }]);
});

test('nothing readable reaches the disk', async () => {
  const { context, directory } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const { gateway } = gatewayWithFiles({ file: Buffer.from('secret-file-content') });
  const message = incoming({ text: 'secret-text', attachments: [incomingFile()] });
  await receiveMessage({ ...context, signal: gateway }, alice.id, message);
  const disk = readDisk(directory);
  // Proves that the search would find readable text.
  expect(disk).toContain('Alice');
  for (const secret of ['secret-', 'Mira Test', 'mira', alice.number]) {
    expect(disk).not.toContain(secret);
  }
});

test('another user cannot open a message, even with a copy of the database', async () => {
  const { context } = createTestApp();
  const [alice, bob] = [await addLinkedUser(context, 'A'), await addLinkedUser(context, 'B')];
  await receiveMessage(context, alice.id, incoming());
  await expect(readBack(context, { ...alice, keyPair: bob.keyPair })).rejects.toThrow();
});

test('the browser notices when the server swaps records', async () => {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  await receiveMessage(context, alice.id, incoming());
  const [chat] = listChats(context.database, alice.id);
  if (!chat) throw new Error('Chat is missing');
  await expect(openChat({ ...chat, id: 'other' }, alice.keyPair)).rejects.toThrow(/original place/);
});

test('stores a message that is delivered twice only once', async () => {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const message = incoming();
  await receiveMessage(context, alice.id, message);
  await receiveMessage(context, alice.id, message);
  expect((await readBack(context, alice)).messages).toHaveLength(1);
});

test.each([0, 5, 65_536, 65_537, 300_000])('restores a file of %i bytes', async (size) => {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const original = randomBytes(size);
  const { gateway, deleted } = gatewayWithFiles({ file: original });
  const message = incoming({ attachments: [incomingFile('file', size)] });
  await receiveMessage({ ...context, signal: gateway }, alice.id, message);
  const stored = (await readBack(context, alice)).messages[0]?.attachments[0]?.stored;
  if (!stored) throw new Error('Attachment was not stored');
  const encrypted = await new Response(context.attachmentFiles.read(alice.id, stored.id)).bytes();
  const decrypted = await (await decryptFile(encrypted, stored.key)).bytes();
  expect(Buffer.from(decrypted).equals(original)).toBe(true);
  expect(deleted).toEqual(['file']);
  await expect(decryptFile(encrypted.subarray(0, -1), stored.key)).rejects.toThrow();
});

test('notices when a file was cut off exactly between two chunks', async () => {
  const key = createFileKey();
  const parts = await Array.fromAsync(encryptFile(new Blob([randomBytes(100_000)]).stream(), key));
  expect(parts).toHaveLength(3);
  const cut = Buffer.concat(parts.slice(0, 2));
  await expect(decryptFile(cut, encodeBytes(key))).rejects.toThrow(/incomplete/);
});

test('keeps the message when its attachment does not fit', async () => {
  // About one kilobyte.
  const { context, directory } = createTestApp({ STORAGE_PER_USER_GB: '0.000001' });
  const alice = await addLinkedUser(context, 'Alice');
  const { gateway } = gatewayWithFiles({ file: randomBytes(5000) });
  // The sender claims it is small.
  const message = incoming({ attachments: [incomingFile('file', 1), incomingFile('gone')] });
  await receiveMessage({ ...context, signal: gateway }, alice.id, message);
  const { messages } = await readBack(context, alice);
  const reasons = messages[0]?.attachments.map(({ missing }) => missing);
  expect(reasons).toEqual(['storage_full', 'unavailable']);
  expect(readdirSync(join(directory, 'attachments', alice.id))).toEqual([]);
});
