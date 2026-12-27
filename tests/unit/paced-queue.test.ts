import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PacedQueue } from '../../src/lib/client/paced-queue.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const never = new AbortController().signal;
const wait = (duration: number) => new Promise<void>((done) => setTimeout(done, duration));

test('does a few things at a time, and goes on after a failure', async () => {
  const queue = new PacedQueue({ atOnce: 2, perMinute: 100 });
  let started = 0;
  const work = async () => {
    started += 1;
    await wait(10);
    if (started === 2) throw new Error('no');
  };
  const results = Promise.allSettled([1, 2, 3, 4].map(() => queue.add(work, never)));
  expect(started).toBe(2);
  await vi.advanceTimersByTimeAsync(30);
  expect((await results).map(({ status }) => status).toSorted()).toContain('rejected');
  expect(started).toBe(4);
});

test('skips what is no longer wanted when it is its turn', async () => {
  const queue = new PacedQueue({ atOnce: 1, perMinute: 100 });
  const unwanted = new AbortController();
  const work = vi.fn(async () => 'done');
  const first = queue.add(() => wait(10), never);
  const second = queue.add(work, unwanted.signal);
  const third = queue.add(async () => 'third', never);
  unwanted.abort();
  await vi.advanceTimersByTimeAsync(10);
  await first;
  expect(await second).toBeUndefined();
  expect(await third).toBe('third');
  expect(work).not.toHaveBeenCalled();
});

test('does first what somebody is waiting for', async () => {
  const queue = new PacedQueue({ atOnce: 1, perMinute: 100 });
  const order: string[] = [];
  const work = (name: string) => async () => void order.push(name);
  void queue.add(() => wait(10), never);
  void queue.add(work('ordinary'), never);
  void queue.add(work('urgent'), never, 'first');
  await vi.advanceTimersByTimeAsync(10);
  expect(order).toEqual(['urgent', 'ordinary']);
});

test('waits when the maximum of a minute is reached', async () => {
  const queue = new PacedQueue({ atOnce: 5, perMinute: 3 });
  const work = vi.fn(async () => undefined);
  for (let index = 0; index < 5; index += 1) void queue.add(work, never);
  await vi.advanceTimersByTimeAsync(59_000);
  expect(work).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1000);
  expect(work).toHaveBeenCalledTimes(5);
});
