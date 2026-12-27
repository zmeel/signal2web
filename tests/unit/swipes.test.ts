import { expect, test } from 'vitest';
import { stepOf } from '../../src/lib/client/swipes.ts';

test('a swipe to the left goes on, and one to the right goes back', () => {
  expect(stepOf(-200, 1000, 400)).toBe(1);
  expect(stepOf(200, 1000, 400)).toBe(-1);
});

test('a short swipe only counts when it is fast', () => {
  expect(stepOf(-60, 1000, 400)).toBeUndefined();
  expect(stepOf(-60, 80, 400)).toBe(1);
  expect(stepOf(-20, 1, 400)).toBeUndefined();
});
