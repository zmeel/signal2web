import { expect, test } from 'vitest';
import { loadConfig } from '../../src/lib/server/config.ts';

test('accepts an https origin', () => {
  expect(loadConfig({ ORIGIN: 'https://chat.example.com' }).origin).toBe(
    'https://chat.example.com'
  );
});

test('accepts plain http only for local development', () => {
  expect(loadConfig({ ORIGIN: 'http://localhost:3000' }).origin).toBe('http://localhost:3000');
  expect(() => loadConfig({ ORIGIN: 'http://chat.example.com' })).toThrow(/https/);
});

test.each([undefined, '', 'not a url', 'https://chat.example.com/path', 'ftp://localhost'])(
  'rejects the origin %s',
  (origin) => {
    expect(() => loadConfig({ ORIGIN: origin })).toThrow(/ORIGIN/);
  }
);

test('rejects settings that would trust proxy headers from anyone', () => {
  const environment = { ORIGIN: 'https://chat.example.com', ADDRESS_HEADER: 'x-forwarded-for' };
  expect(() => loadConfig(environment)).toThrow(/ADDRESS_HEADER/);
});

test('does not repeat an invalid value in the error', () => {
  expect(() => loadConfig({ ORIGIN: 'http://private-host.example' })).toThrow(
    expect.objectContaining({ message: expect.not.stringContaining('private-host') })
  );
});

test('rejects a proxy list that it cannot understand', () => {
  const environment = { ORIGIN: 'https://chat.example.com', TRUSTED_PROXIES: 'my-proxy' };
  expect(() => loadConfig(environment)).toThrow(/TRUSTED_PROXIES/);
});
