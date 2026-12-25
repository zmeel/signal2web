import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { deletePasskey } from '../../src/lib/server/accounts/passkeys.ts';
import {
  createSession,
  deleteOtherSessions,
  deleteSession,
  findSession,
  isRecentlyAuthenticated,
  listSessions
} from '../../src/lib/server/accounts/sessions.ts';
import { setUserDisabled } from '../../src/lib/server/accounts/users.ts';
import { day, minute } from '../../src/lib/server/security/durations.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import { addTestUser, openTestDatabase, type TestUser } from './support/accounts.ts';

const database = openTestDatabase();
let alice: TestUser;
let bob: TestUser;
let count = 0;

beforeEach(() => {
  vi.useFakeTimers();
  count += 1;
  alice = addTestUser(database, `Alice ${count}`);
  bob = addTestUser(database, `Bob ${count}`);
});

afterEach(() => void vi.useRealTimers());

function signIn({ id: userId, passkeyId }: TestUser): string {
  return createSession(database, { userId, passkeyId, device: 'Firefox on Linux' });
}

test('finds the user that belongs to a token', () => {
  expect(findSession(database, signIn(alice))?.user.id).toBe(alice.id);
  expect(findSession(database, 'unknown')).toBeUndefined();
});

test('never stores the token itself', () => {
  const token = signIn(alice);
  const rows = queryAll<{ token_hash: Uint8Array }>(database, 'SELECT * FROM sessions');
  expect(rows.some((row) => Buffer.from(row.token_hash).toString('base64url') === token)).toBe(
    false
  );
});

test('ends after seven idle days', () => {
  const token = signIn(alice);
  vi.advanceTimersByTime(7 * day);
  expect(findSession(database, token)).toBeUndefined();
});

test('ends after thirty days, even when used daily', () => {
  const token = signIn(alice);
  for (let passed = 0; passed < 29; passed += 1) {
    vi.advanceTimersByTime(day);
    expect(findSession(database, token)).toBeDefined();
  }
  vi.advanceTimersByTime(day);
  expect(findSession(database, token)).toBeUndefined();
});

test('counts as recently authenticated for ten minutes', () => {
  const token = signIn(alice);
  const session = findSession(database, token);
  if (!session) throw new Error('Session is missing');
  expect(isRecentlyAuthenticated(session)).toBe(true);
  vi.advanceTimersByTime(10 * minute);
  expect(isRecentlyAuthenticated(session)).toBe(false);
});

test('stops working when the user is disabled', () => {
  const token = signIn(alice);
  setUserDisabled(database, alice.id, true);
  expect(findSession(database, token)).toBeUndefined();
});

test('stops working when its passkey is removed', () => {
  const token = signIn(alice);
  deletePasskey(database, alice.id, alice.passkeyId);
  expect(findSession(database, token)).toBeUndefined();
});

test('cannot be listed or revoked by another user', () => {
  const token = signIn(alice);
  const id = findSession(database, token)?.id ?? '';
  expect(listSessions(database, bob.id)).toEqual([]);
  expect(deleteSession(database, bob.id, id)).toBe(false);
  expect(findSession(database, token)).toBeDefined();
});

test('signing out elsewhere affects only the same user', () => {
  const [first, second, other] = [signIn(alice), signIn(alice), signIn(bob)];
  deleteOtherSessions(database, alice.id, findSession(database, first)?.id ?? '');
  expect(findSession(database, first)).toBeDefined();
  expect(findSession(database, second)).toBeUndefined();
  expect(findSession(database, other)).toBeDefined();
});
