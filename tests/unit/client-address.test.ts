import { expect, test } from 'vitest';
import { rateLimitKey, TrustedProxies } from '../../src/lib/server/security/client-address.ts';

const proxies = new TrustedProxies('172.18.0.0/16, 192.0.2.10, fd00::1');

test('ignores the header when the direct peer is not a trusted proxy', () => {
  expect(proxies.resolveClient('203.0.113.5', '198.51.100.1')).toBe('203.0.113.5');
  expect(new TrustedProxies('').resolveClient('172.18.0.1', '198.51.100.1')).toBe('172.18.0.1');
});

test('uses the address reported by a trusted proxy', () => {
  expect(proxies.resolveClient('172.18.0.1', '198.51.100.1')).toBe('198.51.100.1');
  expect(proxies.resolveClient('::ffff:172.18.0.1', '198.51.100.1')).toBe('198.51.100.1');
  expect(proxies.resolveClient('fd00::1', '2001:db8::5')).toBe('2001:db8::5');
});

test('skips addresses that a client added in front', () => {
  const header = '10.9.9.9, 198.51.100.1, 192.0.2.10';
  expect(proxies.resolveClient('172.18.0.1', header)).toBe('198.51.100.1');
});

test.each([null, '', 'nonsense', '<script>'])('falls back to the proxy for %j', (header) => {
  expect(proxies.resolveClient('172.18.0.1', header)).toBe('172.18.0.1');
});

test.each([
  ['', '172.18.0.1', '198.51.100.1', true],
  ['172.18.0.1', '192.168.1.5', '198.51.100.1', true],
  ['172.18.0.0/16', '172.18.0.1', '198.51.100.1', false],
  ['', '172.18.0.1', null, false],
  ['', '203.0.113.5', '198.51.100.1', false]
])(
  'with setting %j, peer %s and header %j, a proxy is missing: %j',
  (setting, peer, header, is) => {
    expect(new TrustedProxies(setting).isMissingProxy(peer, header)).toBe(is);
  }
);

test('groups IPv6 addresses by network', () => {
  expect(rateLimitKey('2001:db8:1:2:3::4')).toBe(rateLimitKey('2001:db8:1:2:ffff::1'));
  expect(rateLimitKey('2001:db8:1:2::1')).not.toBe(rateLimitKey('2001:db8:1:3::1'));
  expect(rateLimitKey('192.0.2.1')).not.toBe(rateLimitKey('192.0.2.2'));
});
