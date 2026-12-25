import { expect, onTestFinished, test, vi } from 'vitest';
import type { LinkingStatus } from '../../src/lib/shared/linking.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { readAccountStatus } from '../../src/lib/server/messaging/account-status.ts';
import { listChats } from '../../src/lib/server/messaging/chats.ts';
import { DeviceLinking } from '../../src/lib/server/messaging/device-linking.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import {
  deleteSignalAccount,
  findSignalAccount,
  insertSignalAccount
} from '../../src/lib/server/messaging/signal-accounts.ts';
import { SignalConnections } from '../../src/lib/server/messaging/signal-connections.ts';
import type { SignalDevices } from '../../src/lib/server/signal/gateway.ts';
import { linkUri } from '../support/fake-signal-api.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { incoming } from './support/incoming.ts';
import { from, joost, mira, own, startFakeApi } from './support/signal-service.ts';

const quick = { scanPeriod: 300, finishPeriod: 100, confirmationPeriod: 400, checkInterval: 10 };

/** Alice and Bob on a server that is connected to Signal, neither with a linked account. */
async function setUp(changes: Partial<typeof quick> = {}) {
  const { api, url } = await startFakeApi();
  const { context } = createTestApp({ SIGNAL_API_URL: url });
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  for (const { id } of [alice, bob]) deleteSignalAccount(context.database, id);
  const connections = new SignalConnections(context);
  onTestFinished(() => connections.stop());
  const devices = context.devices as SignalDevices;
  const linking = new DeviceLinking(context, devices, connections, { ...quick, ...changes });
  return { api, context, connections, linking, alice: alice.id, bob: bob.id };
}

type Setup = Awaited<ReturnType<typeof setUp>>;

async function waitFor(linking: DeviceLinking, userId: string, state: LinkingStatus['state']) {
  await vi.waitFor(() => expect(linking.status(userId).state).toBe(state));
  return linking.status(userId);
}

/** Starts linking, and scans the QR code with the phone of the given account. */
async function scan({ api, linking }: Setup, userId: string, account = own): Promise<string> {
  await linking.start(userId);
  api.accounts = [...api.accounts, account];
  await waitFor(linking, userId, 'confirming');
  const { message, recipients } = api.sent('/v2/send').at(-1)?.body ?? {};
  expect(recipients).toEqual([account.aci]);
  return /\d{6}/.exec(String(message))?.[0] ?? '';
}

function linkedAccount({ database, masterKey }: AppContext, userId: string) {
  return findSignalAccount(database, masterKey, userId)?.accountId;
}

function otherThan(code: string): string {
  return code === '000000' ? '111111' : '000000';
}

test('links an account with a QR code and a code sent to its owner', async () => {
  const app = await setUp();
  await app.linking.start(app.alice);
  expect(app.linking.status(app.alice)).toMatchObject({ state: 'waiting', uri: linkUri });
  await app.linking.cancel(app.alice);
  const code = await scan(app, app.alice);
  expect(linkedAccount(app.context, app.alice)).toBeUndefined();
  await app.linking.confirm(app.alice, code);
  expect(app.linking.status(app.alice)).toEqual({ state: 'idle' });
  expect(linkedAccount(app.context, app.alice)).toBe(own.aci);
  await vi.waitFor(() => expect(app.api.isListening(own.number)).toBe(true));
  const dataMessage = { timestamp: 1000, message: 'Hi!' };
  app.api.deliver(own.number, from(mira, 'Mira', { dataMessage }));
  const { database } = app.context;
  await vi.waitFor(() => expect(listChats(database, app.alice)).toHaveLength(1));
  expect(listChats(database, app.bob)).toEqual([]);
});

test('someone else cannot see, confirm, cancel or join an attempt', async () => {
  const app = await setUp({ confirmationPeriod: 5000 });
  const code = await scan(app, app.alice);
  expect(app.linking.status(app.bob)).toEqual({ state: 'idle' });
  await expect(app.linking.start(app.bob)).rejects.toThrow('linking_busy');
  await expect(app.linking.confirm(app.bob, code)).rejects.toThrow('not_found');
  await app.linking.cancel(app.bob);
  await app.linking.confirm(app.alice, code);
  expect(linkedAccount(app.context, app.alice)).toBe(own.aci);
});

test('two people starting at the same moment do not share a QR code', async () => {
  const { linking, alice, bob } = await setUp();
  const results = await Promise.allSettled([linking.start(alice), linking.start(bob)]);
  expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected']);
});

test('a phone that belongs to someone else is let go after a few wrong codes', async () => {
  const app = await setUp({ confirmationPeriod: 5000 });
  const code = await scan(app, app.alice);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const wrong = app.linking.confirm(app.alice, otherThan(code));
    await expect(wrong).rejects.toThrow('wrong_code');
  }
  await expect(app.linking.confirm(app.alice, code)).rejects.toThrow('not_found');
  expect(app.linking.status(app.alice)).toEqual({ state: 'failed', reason: 'wrong_code' });
  expect(app.api.accounts).toEqual([]);
});

test('an account whose code is never entered is removed', async () => {
  const app = await setUp({ confirmationPeriod: 100 });
  await scan(app, app.alice);
  expect(await waitFor(app.linking, app.alice, 'failed')).toMatchObject({ reason: 'expired' });
  await vi.waitFor(() => expect(app.api.accounts).toEqual([]));
});

test('an attempt without a scan ends by itself', async () => {
  const { linking, alice, bob } = await setUp({ scanPeriod: 50, finishPeriod: 50 });
  await linking.start(alice);
  expect(await waitFor(linking, alice, 'failed')).toMatchObject({ reason: 'expired' });
  await linking.start(bob);
});

test('someone who keeps starting without finishing has to make room for others', async () => {
  const { api, linking, alice, bob } = await setUp({ scanPeriod: 20, finishPeriod: 20 });
  api.answers.set('/v1/qrcodelink', [500, {}]);
  await expect(linking.start(alice)).rejects.toThrow('signal_unavailable');
  api.answers.clear();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await linking.start(alice);
    await waitFor(linking, alice, 'failed');
  }
  await expect(linking.start(alice)).rejects.toThrow('linking_too_often');
  await linking.start(bob);
  expect(linking.status(bob).state).toBe('waiting');
});

test('a scan after cancelling is undone', async () => {
  const { api, linking, alice } = await setUp();
  await linking.start(alice);
  await linking.cancel(alice);
  expect(linking.status(alice)).toEqual({ state: 'idle' });
  api.accounts = [own];
  await vi.waitFor(() => expect(api.accounts).toEqual([]));
  expect(api.sent('/v2/send')).toEqual([]);
});

/** Alice is linked and has a message. Her phone has unlinked the device since. */
async function setUpUnlinked() {
  const app = await setUp();
  const { database, masterKey } = app.context;
  insertSignalAccount(database, masterKey, { userId: app.alice, accountId: own.aci });
  await receiveMessage(app.context, app.alice, incoming());
  return app;
}

test('linking the same account again keeps the messages and needs no code', async () => {
  const app = await setUpUnlinked();
  expect(await readAccountStatus(app.context, app.alice)).toMatchObject({ isMissing: true });
  await app.linking.start(app.alice);
  expect(app.api.sent('/v1/devices').map(({ path }) => path)).toContainEqual(
    expect.stringContaining(own.aci)
  );
  app.api.accounts = [own];
  await waitFor(app.linking, app.alice, 'idle');
  await vi.waitFor(() => expect(app.api.isListening(own.number)).toBe(true));
  expect(await readAccountStatus(app.context, app.alice)).toMatchObject({ isMissing: false });
  expect(listChats(app.context.database, app.alice)).toHaveLength(1);
  expect(app.api.sent('/v2/send')).toEqual([]);
});

test('another account cannot take the place of the linked one', async () => {
  const app = await setUpUnlinked();
  await app.linking.start(app.alice);
  app.api.accounts = [joost];
  expect(await waitFor(app.linking, app.alice, 'failed')).toMatchObject({
    reason: 'other_account'
  });
  await vi.waitFor(() => expect(app.api.accounts).toEqual([]));
  expect(linkedAccount(app.context, app.alice)).toBe(own.aci);
});

test('removes accounts from the service that belong to nobody here', async () => {
  const app = await setUpUnlinked();
  app.api.accounts = [own, joost];
  await app.linking.removeUnknownAccounts();
  expect(app.api.accounts).toEqual([own]);
});

test('unlinking also removes the keys of the device from the service', async () => {
  const app = await setUpUnlinked();
  app.api.accounts = [own];
  await app.connections.unlink(app.alice);
  expect(app.api.accounts).toEqual([]);
  expect(listChats(app.context.database, app.alice)).toEqual([]);
});

test('says so when the service cannot be reached, and allows another try', async () => {
  const { api, linking, alice } = await setUp();
  api.answers.set('/v1/qrcodelink', [500, {}]);
  await expect(linking.start(alice)).rejects.toThrow('signal_unavailable');
  api.answers.clear();
  await linking.start(alice);
});
