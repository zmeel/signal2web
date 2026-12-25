import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { LinkingLimit } from '../../src/lib/server/messaging/linking-limit.ts';
import { hour } from '../../src/lib/server/security/durations.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function countFive(limit: LinkingLimit): void {
  for (let attempt = 0; attempt < 5; attempt += 1) limit.count('alice');
}

test('the limit holds for one user, and for an hour', () => {
  const limit = new LinkingLimit();
  countFive(limit);
  expect(limit.isReached('alice')).toBe(true);
  expect(limit.isReached('bob')).toBe(false);
  vi.advanceTimersByTime(hour);
  expect(limit.isReached('alice')).toBe(false);
});

test('linking successfully starts the count again', () => {
  const limit = new LinkingLimit();
  countFive(limit);
  limit.reset('alice');
  expect(limit.isReached('alice')).toBe(false);
});
