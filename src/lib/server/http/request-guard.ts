import { redirect, type RequestEvent } from '@sveltejs/kit';
import { findSession } from '../accounts/sessions.ts';
import type { AppContext } from '../app-context.ts';
import { log } from '../logger.ts';
import { RequestError } from '../request-error.ts';
import { rateLimitKey } from '../security/client-address.ts';
import type { RateLimit } from '../security/rate-limits.ts';
import { checkAccess, isForgedRequest } from './access-rules.ts';
import { errorResponse } from './error-response.ts';
import { readSessionToken } from './session-cookie.ts';

/** Fills in event.locals. Returns a response only when the request must stop here. */
export async function guardRequest(
  event: RequestEvent,
  context: AppContext
): Promise<Response | undefined> {
  identifyClient(event, context);
  const { locals, route, request } = event;
  const wait = await secondsToWait(event);
  if (wait > 0) return tooManyRequests(wait);
  if (isForgedRequest(request, context.config.origin)) {
    return errorResponse(new RequestError('forbidden'));
  }
  // Unknown addresses have no route and simply end in "not found".
  if (route.id === null) return undefined;
  const access = checkAccess(route.id, locals.session);
  if (access === 'forbidden') return errorResponse(new RequestError('forbidden'));
  return access === 'sign_in_required' ? askToSignIn(event) : undefined;
}

let hasWarned = false;

/** Once is enough: the settings cannot change while the app runs. */
function warnAboutMissingProxy(isMissing: boolean): void {
  if (!isMissing || hasWarned) return;
  hasWarned = true;
  log('proxy_not_trusted');
}

function identifyClient(
  { locals, request, cookies, getClientAddress }: RequestEvent,
  context: AppContext
): void {
  const forwardedFor = request.headers.get('x-forwarded-for');
  const { trustedProxies } = context.config;
  warnAboutMissingProxy(trustedProxies.isMissingProxy(getClientAddress(), forwardedFor));
  locals.context = context;
  locals.clientAddress = trustedProxies.resolveClient(getClientAddress(), forwardedFor);
  const token = readSessionToken(cookies);
  locals.session = token ? findSession(context.database, token) : undefined;
}

function rateLimitsFor({ locals, route }: RequestEvent): [RateLimit, string][] {
  const user = locals.session?.user;
  // On its own, so that looking through pictures does not get in the way of anything else.
  if (user && route.id === '/api/attachments/[id]') return [['attachments', user.id]];
  const address = rateLimitKey(locals.clientAddress);
  const checks: [RateLimit, string][] = [['address', address]];
  if (route.id?.startsWith('/api/auth/')) checks.push(['authentication', address]);
  if (route.id?.startsWith('/api/auth/recovery/')) checks.push(['recovery', address]);
  if (user) checks.push(['account', user.id]);
  return checks;
}

async function secondsToWait(event: RequestEvent): Promise<number> {
  const { rateLimits } = event.locals.context;
  const checks = rateLimitsFor(event);
  const waits = await Promise.all(checks.map((check) => rateLimits.secondsToWait(...check)));
  return Math.max(...waits);
}

function tooManyRequests(seconds: number): Response {
  const response = errorResponse(new RequestError('too_many_requests'));
  response.headers.set('Retry-After', String(seconds));
  return response;
}

function askToSignIn({ route, isDataRequest }: RequestEvent): Response {
  if (route.id?.startsWith('/api/')) return errorResponse(new RequestError('sign_in_required'));
  // In-app navigation needs SvelteKit's own redirect format.
  if (isDataRequest) redirect(303, '/login');
  return new Response(null, { status: 303, headers: { location: '/login' } });
}
