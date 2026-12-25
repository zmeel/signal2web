import { expect, test, vi } from 'vitest';
import { SlowSource } from '../../src/lib/server/signal/rest/slow-source.ts';

/** A source whose loads finish only when the test says so. */
function setUp() {
  const loads: PromiseWithResolvers<string>[] = [];
  const load = vi.fn(() => {
    const next = Promise.withResolvers<string>();
    loads.push(next);
    return next.promise;
  });
  return { load, loads, source: new SlowSource(load) };
}

test('continues in the background when loading takes longer than the patience', async () => {
  const { load, loads, source } = setUp();
  await source.refresh(1000, 10);
  expect(source.isLoading).toBe(true);
  expect(source.latest).toBeUndefined();
  // Everyone who asks in the meantime waits for the same load.
  const waiting = source.refresh(1000, 1000);
  loads[0]?.resolve('first');
  await waiting;
  expect(source.latest).toBe('first');
  await source.refresh(1000, 1000);
  expect(load).toHaveBeenCalledTimes(1);
});

test('keeps the old value while a newer one is loading', async () => {
  const { loads, source } = setUp();
  const first = source.refresh(1000, 1000);
  loads[0]?.resolve('first');
  await first;
  await source.refresh(0, 10);
  expect(source.latest).toBe('first');
  expect(source.isLoading).toBe(true);
});

test('reports a failure in the background once, and then tries again', async () => {
  const { load, loads, source } = setUp();
  await source.refresh(1000, 0);
  loads[0]?.reject(new Error('Broken'));
  await vi.waitFor(() => expect(source.isLoading).toBe(false));
  await expect(source.refresh(1000, 1000)).rejects.toThrow('Broken');
  const again = source.refresh(1000, 1000);
  loads[1]?.resolve('second');
  await again;
  expect(source.latest).toBe('second');
  expect(load).toHaveBeenCalledTimes(2);
});

test('loads again after something changed, even while loading', async () => {
  const { load, loads, source } = setUp();
  const first = source.refresh(1000, 1000);
  source.expire();
  loads[0]?.resolve('outdated');
  await first;
  const second = source.refresh(1000, 1000);
  expect(load).toHaveBeenCalledTimes(2);
  loads[1]?.resolve('new');
  await second;
  expect(source.latest).toBe('new');
});
