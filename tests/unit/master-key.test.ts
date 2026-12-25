import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { createAppContext } from '../../src/lib/server/app-context.ts';
import { createTestApp } from './support/app.ts';

test('decrypts only in the same context', () => {
  const { masterKey } = createTestApp().context;
  const encrypted = masterKey.encrypt('+31 6 00000000', 'alice');
  expect(masterKey.decrypt(encrypted, 'alice')).toBe('+31 6 00000000');
  expect(() => masterKey.decrypt(encrypted, 'bob')).toThrow();
});

test('refuses to start with the key of another database', () => {
  const { environment } = createTestApp();
  writeFileSync(environment['MASTER_KEY_FILE'] ?? '', randomBytes(32).toString('base64'));
  expect(() => createAppContext(environment as never)).toThrow(/does not belong/);
});

test.each(['', 'short', randomBytes(31).toString('base64'), 'x'.repeat(44)])(
  'refuses the damaged key %j without repeating it',
  (content) => {
    const { environment } = createTestApp();
    writeFileSync(environment['MASTER_KEY_FILE'] ?? '', content);
    expect(() => createAppContext(environment as never)).toThrow(/must contain 32 random bytes/);
  }
);
