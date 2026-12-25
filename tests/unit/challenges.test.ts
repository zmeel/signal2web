import { afterEach, expect, test, vi } from 'vitest';
import { Challenges } from '../../src/lib/server/security/challenges.ts';
import { minute } from '../../src/lib/server/security/durations.ts';

afterEach(() => void vi.useRealTimers());

test('accepts a challenge once', () => {
  const challenges = new Challenges();
  challenges.issue('abc', 'authentication');
  expect(challenges.consume('abc', 'authentication')).toBe(true);
  expect(challenges.consume('abc', 'authentication')).toBe(false);
});

test('rejects a challenge that was issued for something else', () => {
  const challenges = new Challenges();
  challenges.issue('abc', 'enrol:alice');
  expect(challenges.consume('abc', 'enrol:bob')).toBe(false);
});

test('rejects an expired challenge', () => {
  vi.useFakeTimers();
  const challenges = new Challenges();
  challenges.issue('abc', 'authentication');
  vi.advanceTimersByTime(15 * minute);
  expect(challenges.consume('abc', 'authentication')).toBe(false);
});
