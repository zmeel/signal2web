import { expect, test } from 'vitest';
import { refuseRoot } from '../../src/lib/server/security/process-user.ts';

test('refuses to run as root', () => {
  expect(() => refuseRoot(0)).toThrow(/root/);
});

test('runs as an ordinary user', () => {
  expect(() => refuseRoot(10001)).not.toThrow();
});
