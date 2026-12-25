import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createSession,
  deleteSession,
  listSessions
} from '../../src/lib/server/accounts/sessions.ts';
import { setUserDisabled } from '../../src/lib/server/accounts/users.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { readChat } from '../../src/lib/server/messaging/read.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { Notifications } from '../../src/lib/server/notifications/notifications.ts';
import { isPushService } from '../../src/lib/server/notifications/push-services.ts';
import { loadPushKey } from '../../src/lib/server/notifications/push-key.ts';
import type { PushResult } from '../../src/lib/server/notifications/send-push.ts';
import {
  hasSubscription,
  saveSubscription
} from '../../src/lib/server/notifications/subscriptions.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { gatewayWithFiles, incoming } from './support/incoming.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function setUp() {
  const app = createTestApp();
  const send = vi.fn(async (): Promise<PushResult> => 'sent');
  const { gateway: signal } = gatewayWithFiles({});
  const notifications = new Notifications(app.context, send);
  const context: AppContext = { ...app.context, signal, notifications };
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  return { context, send, alice, bob };
}

function subscribe(context: AppContext, { id: userId, passkeyId }: LinkedUser, name: string) {
  const { database, masterKey } = context;
  const before = new Set(listSessions(database, userId).map(({ id }) => id));
  createSession(database, { userId, passkeyId, device: name });
  const sessionId = listSessions(database, userId).find(({ id }) => !before.has(id))?.id ?? '';
  const endpoint = `https://updates.push.services.mozilla.com/${name}`;
  saveSubscription(database, masterKey, { sessionId, endpoint });
  return { sessionId, endpoint };
}

const afterDelay = () => vi.advanceTimersByTimeAsync(10_000);

test('announces several new messages once, and only to the browsers of their owner', async () => {
  const { context, send, alice, bob } = await setUp();
  const phone = subscribe(context, alice, 'phone');
  const laptop = subscribe(context, alice, 'laptop');
  subscribe(context, bob, 'other');
  await receiveMessage(context, alice.id, incoming());
  await receiveMessage(context, alice.id, incoming());
  expect(send).not.toHaveBeenCalled();
  await afterDelay();
  expect(send.mock.calls.flat().sort()).toEqual([laptop.endpoint, phone.endpoint]);
});

test('stays silent about own messages and those that were read right away', async () => {
  const { context, send, alice } = await setUp();
  subscribe(context, alice, 'phone');
  await receiveMessage(context, alice.id, incoming({ author: undefined }));
  const message = incoming();
  await receiveMessage(context, alice.id, message);
  const [chat] = listChats(context.database, alice.id);
  const mark = { address: message.chat.address, until: message.sentAt, messages: [] };
  await readChat(context, alice.id, chat?.id ?? '', mark);
  await afterDelay();
  expect(send).not.toHaveBeenCalled();
});

test('stops as soon as the session ends or the account is disabled', async () => {
  const { context, send, alice, bob } = await setUp();
  const { database } = context;
  deleteSession(database, alice.id, subscribe(context, alice, 'phone').sessionId);
  subscribe(context, bob, 'laptop');
  setUserDisabled(database, bob.id, true);
  for (const { id } of [alice, bob]) await receiveMessage(context, id, incoming());
  await afterDelay();
  expect(send).not.toHaveBeenCalled();
  expect(queryAll(database, 'SELECT * FROM push_subscriptions')).toHaveLength(1);
});

test('forgets a browser that has gone, and survives a failing service', async () => {
  const { context, send, alice } = await setUp();
  const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  const { sessionId } = subscribe(context, alice, 'phone');
  send.mockRejectedValueOnce(new Error('secret endpoint'));
  await receiveMessage(context, alice.id, incoming());
  await afterDelay();
  expect(write.mock.lastCall?.[0]).toContain('notification_failed');
  expect(write.mock.lastCall?.[0]).not.toContain('secret');
  expect(hasSubscription(context.database, sessionId)).toBe(true);
  send.mockResolvedValueOnce('gone');
  await receiveMessage(context, alice.id, incoming());
  await afterDelay();
  expect(hasSubscription(context.database, sessionId)).toBe(false);
});

test('a test goes only to the browser that asked, and reports a refusal', async () => {
  const { context, send, alice, bob } = await setUp();
  const { notifications } = context;
  const phone = subscribe(context, alice, 'phone');
  subscribe(context, alice, 'laptop');
  await notifications.sendTest(alice.id, phone.sessionId);
  expect(send.mock.calls).toEqual([[phone.endpoint]]);
  await expect(notifications.sendTest(bob.id, phone.sessionId)).rejects.toThrow('push_refused');
  send.mockResolvedValueOnce('gone');
  await expect(notifications.sendTest(alice.id, phone.sessionId)).rejects.toThrow('push_refused');
});

test('a browser that changes hands belongs to the last session only', async () => {
  const { context, alice, bob } = await setUp();
  const first = subscribe(context, alice, 'shared');
  const second = subscribe(context, bob, 'shared');
  expect(hasSubscription(context.database, first.sessionId)).toBe(false);
  expect(hasSubscription(context.database, second.sessionId)).toBe(true);
});

test('stores neither the address nor the private key readable, and keeps the key', async () => {
  const { context, alice } = await setUp();
  const { database, masterKey, pushPublicKey } = context;
  subscribe(context, alice, 'phone');
  const key = loadPushKey(database, masterKey);
  expect(key.publicKey).toBe(pushPublicKey);
  const rows = ['push_key', 'push_subscriptions'].flatMap((table) =>
    queryAll<Record<string, unknown>>(database, `SELECT * FROM ${table}`)
  );
  const stored = rows
    .flatMap((row) => Object.values(row))
    .map((value) => (value instanceof Uint8Array ? Buffer.from(value).toString() : value));
  expect(stored.join()).not.toContain('mozilla');
  expect(stored.join()).not.toContain(key.privateKey);
});

test.each([
  ['https://fcm.googleapis.com/fcm/send/abc', true],
  ['https://web.push.apple.com/abc', true],
  ['https://wns2-par02p.notify.windows.com/w/?token=abc', true],
  ['http://fcm.googleapis.com/abc', false],
  ['https://fcm.googleapis.com:8443/abc', false],
  ['https://user@fcm.googleapis.com/abc', false],
  ['https://fcm.googleapis.com.attacker.example/abc', false],
  ['https://push.apple.com.attacker.example/abc', false],
  ['https://evilpush.apple.com.example/abc', false],
  ['http://signal:8080/v1/accounts', false],
  ['https://127.0.0.1/abc', false],
  ['not a link', false]
])('accepts only known push services: %s', (endpoint, isAccepted) => {
  expect(isPushService(endpoint)).toBe(isAccepted);
});
