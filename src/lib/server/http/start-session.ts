import type { RequestEvent } from '@sveltejs/kit';
import { createSession } from '../accounts/sessions.ts';
import { describeDevice } from './device-label.ts';
import { writeSessionToken } from './session-cookie.ts';

export function startSession(event: RequestEvent, userId: string, passkeyId: string): void {
  const device = describeDevice(event.request.headers.get('user-agent'));
  const { database } = event.locals.context;
  writeSessionToken(event.cookies, createSession(database, { userId, passkeyId, device }));
}
