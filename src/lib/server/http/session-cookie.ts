import type { Cookies } from '@sveltejs/kit';
import { sessionLifetime } from '../accounts/sessions.ts';

/** Browsers accept the __Host- prefix only with Secure, Path=/ and no Domain. */
const name = '__Host-signal2web-session';
const attributes = { path: '/', httpOnly: true, secure: true, sameSite: 'strict' } as const;

export function readSessionToken(cookies: Cookies): string | undefined {
  return cookies.get(name);
}

export function writeSessionToken(cookies: Cookies, token: string): void {
  cookies.set(name, token, { ...attributes, maxAge: sessionLifetime / 1000 });
}

export function clearSessionToken(cookies: Cookies): void {
  cookies.delete(name, attributes);
}
