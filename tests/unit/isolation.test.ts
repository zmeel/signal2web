import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import { resetUser } from '../../src/lib/server/accounts/administration.ts';
import { ownsAttachment } from '../../src/lib/server/messaging/attachments.ts';
import { listChats, requireChat } from '../../src/lib/server/messaging/chats.ts';
import { insertMessage, listMessages } from '../../src/lib/server/messaging/messages.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import {
  deleteSignalAccount,
  insertSignalAccount,
  listSignalAccounts
} from '../../src/lib/server/messaging/signal-accounts.ts';
import { queryAll, queryOne } from '../../src/lib/server/storage/database.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { gatewayWithFiles, incoming, incomingFile } from './support/incoming.ts';

async function setUp() {
  const app = createTestApp();
  const { gateway } = gatewayWithFiles({ file: randomBytes(100) });
  const context = { ...app.context, signal: gateway };
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  // Both talk to the same contact, which must still lead to two separate chats.
  await receiveMessage(context, alice.id, incoming({ attachments: [incomingFile()] }));
  await receiveMessage(context, bob.id, incoming());
  const chatId = listChats(context.database, alice.id)[0]?.id ?? '';
  return { context, database: context.database, alice, bob, chatId };
}

test('each user sees only their own chats', async () => {
  const { database, alice, bob, chatId } = await setUp();
  expect(listChats(database, alice.id)).toHaveLength(1);
  expect(listChats(database, bob.id)).toHaveLength(1);
  expect(listChats(database, bob.id)[0]?.id).not.toBe(chatId);
});

test('knowing the ID of a chat or attachment does not give access', async () => {
  const { database, alice, bob, chatId } = await setUp();
  expect(() => requireChat(database, bob.id, chatId)).toThrow(/not_found/);
  expect(listMessages(database, bob.id, { chatId, size: 50 }).messages).toEqual([]);
  const { id } = queryOne<{ id: string }>(database, 'SELECT id FROM attachments') ?? { id: '' };
  expect(ownsAttachment(database, alice.id, id)).toBe(true);
  expect(ownsAttachment(database, bob.id, id)).toBe(false);
});

test('the database refuses a message in the chat of another user', async () => {
  const { database, bob, chatId } = await setUp();
  const message = {
    id: 'forged',
    userId: bob.id,
    chatId,
    fingerprint: randomBytes(32),
    sentAt: 1,
    sealed: randomBytes(100),
    expiresIn: null,
    expiresAt: null
  };
  expect(() => insertMessage(database, message)).toThrow(/FOREIGN KEY/);
});

test('one Signal account cannot belong to two users', async () => {
  const { context, database, alice, bob } = await setUp();
  const account = { userId: bob.id, accountId: alice.accountId };
  deleteSignalAccount(database, bob.id);
  expect(() => insertSignalAccount(database, context.masterKey, account)).toThrow(/UNIQUE/);
});

test('an encrypted account ID cannot be moved to another user', async () => {
  const { context, database, alice, bob } = await setUp();
  const sql = 'SELECT encrypted_account_id AS value FROM signal_accounts WHERE user_id = ?';
  const value = queryOne<{ value: Uint8Array }>(database, sql, alice.id)?.value ?? null;
  const swap = 'UPDATE signal_accounts SET encrypted_account_id = ? WHERE user_id = ?';
  database.prepare(swap).run(value, bob.id);
  expect(() => listSignalAccounts(database, context.masterKey)).toThrow();
});

test('the database does not show that two users know the same contact', async () => {
  const { database } = await setUp();
  const sql = 'SELECT address_fingerprint AS value FROM chats';
  const [first, second] = queryAll<{ value: Uint8Array }>(database, sql);
  expect(first?.value).not.toEqual(second?.value);
});

test('a reset removes only the messages of that user', async () => {
  const { database, alice, bob } = await setUp();
  resetUser(database, alice.id, {});
  expect(listChats(database, alice.id)).toEqual([]);
  expect(queryAll(database, 'SELECT id FROM attachments')).toEqual([]);
  expect(listChats(database, bob.id)).toHaveLength(1);
});
