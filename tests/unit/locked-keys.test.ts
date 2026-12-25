import type { RequestEvent } from '@sveltejs/kit';
import { expect, test } from 'vitest';
import { saveKeyWrap } from '../../src/lib/server/accounts/key-wraps.ts';
import { createSession, findSession } from '../../src/lib/server/accounts/sessions.ts';
import { execute, type Database } from '../../src/lib/server/storage/database.ts';
import { GET as getKeys } from '../../src/routes/api/account/keys/+server.ts';
import { GET as getPassphraseKeys } from '../../src/routes/api/account/passphrase/+server.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';

type Handler = (event: never) => Response | Promise<Response>;

function addKeyWraps(database: Database, userId: string): void {
  const shared = { passkeyId: null, ciphertext: new Uint8Array(72) };
  saveKeyWrap(database, userId, { ...shared, method: 'recovery', salt: null });
  saveKeyWrap(database, userId, { ...shared, method: 'passphrase', salt: new Uint8Array(16) });
}

/** Calls an endpoint as a user who confirmed their passkey the given time ago. */
async function setUp(minutesAgo: number) {
  const { context } = createTestApp();
  const { database } = context;
  const { id: userId, passkeyId } = await addLinkedUser(context, 'Alice');
  addKeyWraps(database, userId);
  const token = createSession(database, { userId, passkeyId, device: 'Test' });
  execute(database, 'UPDATE sessions SET authenticated_at = ?', Date.now() - minutesAgo * 60_000);
  const session = findSession(database, token);
  const event = { locals: { context, session } } as unknown as RequestEvent;
  return async (handler: Handler) => {
    const response = await handler(event as never);
    return { status: response.status, text: await response.text() };
  };
}

test('an old sign-in gives the other keys, but not the one locked with a passphrase', async () => {
  const call = await setUp(11);
  const keys = await call(getKeys);
  expect(keys.text).toContain('recovery');
  expect(keys.text).not.toContain('passphrase');
  const refusal = await call(getPassphraseKeys);
  expect(refusal.status).toBe(403);
  expect(refusal.text).toContain('recent_sign_in_required');
  expect(refusal.text).not.toContain('ciphertext');
});

test('a recent sign-in gives the key locked with a passphrase', async () => {
  const { status, text } = await (await setUp(9))(getPassphraseKeys);
  expect(status).toBe(200);
  expect(text).toContain('passphrase');
});
