import { globSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Session } from '../../src/lib/server/accounts/sessions.ts';
import {
  checkAccess,
  isForgedRequest,
  publicRoutes
} from '../../src/lib/server/http/access-rules.ts';

function sessionOf(isAdmin: boolean): Session {
  const user = { id: 'id', name: 'Name', isAdmin };
  return { id: 'session', user, lastSeenAt: 0, authenticatedAt: 0 };
}

const files = globSync('**/{+page.svelte,+server.ts}', { cwd: 'src/routes' });
const routes = files.map((file) => `/${file.split('/').slice(0, -1).join('/')}`);

test('finds the routes of the app', () => {
  expect(routes).toContain('/api/account/keys');
  expect(routes).toContain('/');
});

test('the public routes are exactly these', () => {
  const open = routes.filter((route) => checkAccess(route, undefined) === 'allowed');
  expect(open.toSorted()).toEqual([...publicRoutes].toSorted());
});

test('every admin route refuses ordinary users', () => {
  const adminRoutes = routes.filter((route) => route.includes('/admin'));
  expect(adminRoutes.length).toBeGreaterThan(3);
  for (const route of adminRoutes) {
    expect(checkAccess(route, sessionOf(false))).toBe('forbidden');
    expect(checkAccess(route, sessionOf(true))).toBe('allowed');
  }
});

test('protects admin pages inside a route group too', () => {
  expect(checkAccess('/(app)/admin', sessionOf(false))).toBe('forbidden');
});

test('changes need the origin of the app itself', () => {
  const own = 'https://chat.example.com';
  const request = (method: string, origin?: string) =>
    new Request(own, { method, headers: origin ? { origin } : {} });
  expect(isForgedRequest(request('GET'), own)).toBe(false);
  expect(isForgedRequest(request('POST', own), own)).toBe(false);
  expect(isForgedRequest(request('POST'), own)).toBe(true);
  expect(isForgedRequest(request('DELETE', 'https://attacker.example'), own)).toBe(true);
  expect(isForgedRequest(request('POST', 'null'), own)).toBe(true);
});
