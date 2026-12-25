import { afterEach, expect, test, vi } from 'vitest';
import {
  createSignupInvite,
  deleteExpiredInvites,
  inviteLink,
  listInvites,
  requireInvite
} from '../../src/lib/server/accounts/invites.ts';
import { day } from '../../src/lib/server/security/durations.ts';
import { openTestDatabase } from './support/accounts.ts';

afterEach(() => void vi.useRealTimers());

test('expires after three days', () => {
  vi.useFakeTimers();
  const database = openTestDatabase();
  const token = createSignupInvite(database, false);
  vi.advanceTimersByTime(3 * day - 1);
  expect(requireInvite(database, token).kind).toBe('signup');
  vi.advanceTimersByTime(1);
  expect(() => requireInvite(database, token)).toThrow('invite_invalid');
  expect(listInvites(database)).toEqual([]);
  deleteExpiredInvites(database);
});

test('keeps the token out of the part of the address that servers see', () => {
  const link = new URL(inviteLink('https://chat.example.com', 'secret-token'));
  expect(link.hash).toBe('#secret-token');
  expect(link.pathname + link.search).toBe('/invite');
});
