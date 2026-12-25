import type { RequestEvent } from '@sveltejs/kit';
import { expect, test } from 'vitest';
import { createSession, findSession } from '../../src/lib/server/accounts/sessions.ts';
import { startSession } from '../../src/lib/server/http/start-session.ts';
import { addTestUser } from './support/accounts.ts';
import { createTestApp } from './support/app.ts';

test('signing in ends the session that the browser had, and no other', () => {
  const { context } = createTestApp();
  const { database } = context;
  const [alice, bob] = ['Alice', 'Bob'].map((name) => addTestUser(database, name));
  if (!alice || !bob) throw new Error('Missing user');
  const signIn = () =>
    createSession(database, { userId: alice.id, passkeyId: alice.passkeyId, device: 'Test' });
  const [previous, elsewhere] = [signIn(), signIn()];
  const written: string[] = [];
  const event = {
    locals: { context, session: findSession(database, previous) },
    request: new Request('https://chat.example.com'),
    cookies: { set: (_: string, value: string) => void written.push(value) }
  };
  startSession(event as unknown as RequestEvent, bob.id, bob.passkeyId);
  expect(findSession(database, previous)).toBeUndefined();
  expect(findSession(database, elsewhere)?.user.id).toBe(alice.id);
  expect(findSession(database, written[0] ?? '')?.user.id).toBe(bob.id);
});
