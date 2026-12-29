import type { RequestEvent } from '@sveltejs/kit';
import { expect, test } from 'vitest';
import { listAuditEntriesAbout } from '../../src/lib/server/accounts/audit-log.ts';
import { listDevicePins, maximumAttempts } from '../../src/lib/server/accounts/device-pins.ts';
import { replaceCredentials } from '../../src/lib/server/accounts/enrolment.ts';
import { createSession, findSession } from '../../src/lib/server/accounts/sessions.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { createId, createToken } from '../../src/lib/server/security/tokens.ts';
import { execute, queryAll } from '../../src/lib/server/storage/database.ts';
import { PUT } from '../../src/routes/api/account/pins/+server.ts';
import { DELETE } from '../../src/routes/api/account/pins/[id]/+server.ts';
import { POST } from '../../src/routes/api/account/pins/[id]/unlock/+server.ts';
import { createKeys, createPasskey } from './support/accounts.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';

type Handler = (event: never) => Response | Promise<Response>;

const wrap = Buffer.alloc(72, 7).toString('base64url');

async function addUser(context: AppContext, name: string) {
  const { id: userId, passkeyId } = await addLinkedUser(context, name);
  const token = createSession(context.database, { userId, passkeyId, device: 'Test' });
  const call = async (handler: Handler, pinId: string, body?: unknown) => {
    const headers = { 'content-type': 'application/json' };
    const init = { method: 'POST', headers, body: JSON.stringify(body ?? {}) };
    const request = new Request('https://chat.example.com', init);
    const session = findSession(context.database, token);
    const locals = { context, session, clientAddress: '10.0.0.1' };
    const event = { locals, request, params: { id: pinId } } as unknown as RequestEvent;
    const response = await handler(event as never);
    return { status: response.status, text: await response.text() };
  };
  return { userId, call };
}

async function setUp() {
  const { context } = createTestApp();
  const alice = await addUser(context, 'Alice');
  const pin = { id: createId(), verifier: createToken() };
  expect((await alice.call(PUT, '', { ...pin, wrap })).status).toBe(200);
  const attempt = (verifier: string) => alice.call(POST, pin.id, { verifier });
  return { context, database: context.database, alice, pin, attempt };
}

test('gives the locked key for the right PIN only', async () => {
  const { pin, attempt } = await setUp();
  const refusal = await attempt(createToken());
  expect(refusal.text).toContain('wrong_pin');
  expect(refusal.text).not.toContain(wrap);
  expect((await attempt(pin.verifier)).text).toContain(wrap);
});

test('removes the PIN after too many wrong attempts, even for the right one', async () => {
  const { database, alice, pin, attempt } = await setUp();
  for (let count = 1; count < maximumAttempts; count += 1) {
    expect((await attempt(createToken())).text).toContain('wrong_pin');
  }
  expect((await attempt(createToken())).text).toContain('pin_blocked');
  expect((await attempt(pin.verifier)).text).toContain('pin_blocked');
  expect(listDevicePins(database, alice.userId)).toEqual([]);
  const events = listAuditEntriesAbout(database, alice.userId, 10).map(({ event }) => event);
  expect(events).toEqual(['pin_blocked', 'pin_set']);
});

test('starts counting again after the right PIN', async () => {
  const { pin, attempt } = await setUp();
  for (let round = 0; round < 3; round += 1) {
    for (let count = 1; count < maximumAttempts; count += 1) await attempt(createToken());
    expect((await attempt(pin.verifier)).status).toBe(200);
  }
});

test('keeps the PIN of one user away from another', async () => {
  const { context, database, alice, pin, attempt } = await setUp();
  const bob = await addUser(context, 'Bob');
  for (let count = 0; count < maximumAttempts; count += 1) {
    const { text } = await bob.call(POST, pin.id, { verifier: pin.verifier });
    expect(text).toContain('pin_blocked');
  }
  expect((await bob.call(DELETE, pin.id)).status).toBe(404);
  expect((await bob.call(PUT, '', { ...pin, wrap })).status).toBe(200);
  expect(listDevicePins(database, alice.userId)).toHaveLength(1);
  expect((await attempt(pin.verifier)).status).toBe(200);
});

test('needs a recent sign-in to set a PIN', async () => {
  const { database, alice, pin } = await setUp();
  execute(database, 'UPDATE sessions SET authenticated_at = 0');
  const { text } = await alice.call(PUT, '', { ...pin, wrap });
  expect(text).toContain('recent_sign_in_required');
});

test('stops working when removed, and when the account is recovered', async () => {
  const { database, alice, pin, attempt } = await setUp();
  expect((await alice.call(DELETE, pin.id)).status).toBe(200);
  expect((await attempt(pin.verifier)).text).toContain('pin_blocked');
  await alice.call(PUT, '', { ...pin, wrap });
  replaceCredentials(database, alice.userId, createPasskey(), createKeys());
  expect(listDevicePins(database, alice.userId)).toEqual([]);
});

test('does not store the proof of the PIN itself', async () => {
  const { database, pin } = await setUp();
  const [row] = queryAll<{ verifier_hash: Uint8Array }>(database, 'SELECT * FROM device_pins');
  expect(Buffer.from(row?.verifier_hash ?? []).toString('base64url')).not.toBe(pin.verifier);
});
