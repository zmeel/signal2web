import type { Session } from '../accounts/sessions.ts';

export type Access = 'allowed' | 'sign_in_required' | 'forbidden';

/** Every route that is not listed here needs a session, so a new route starts protected. */
export const publicRoutes: ReadonlySet<string> = new Set([
  '/healthz',
  '/login',
  '/invite',
  '/recover',
  '/api/auth/login/options',
  '/api/auth/login/complete',
  '/api/auth/invite/inspect',
  '/api/auth/invite/options',
  '/api/auth/invite/complete',
  '/api/auth/recovery/options',
  '/api/auth/recovery/complete'
]);

/** Matches at any depth, so moving admin pages into a route group cannot expose them. */
const adminArea = /\/admin(\/|$)/;

export function checkAccess(route: string, session: Session | undefined): Access {
  if (publicRoutes.has(route)) return 'allowed';
  if (!session) return 'sign_in_required';
  if (adminArea.test(route) && !session.user.isAdmin) return 'forbidden';
  return 'allowed';
}

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Browsers always send Origin with requests that change something. Requiring it
 * blocks forged requests from other sites, whatever their content type.
 */
export function isForgedRequest(request: Request, ownOrigin: string): boolean {
  return !safeMethods.has(request.method) && request.headers.get('origin') !== ownOrigin;
}
