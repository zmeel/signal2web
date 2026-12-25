import type { RequestEvent } from '@sveltejs/kit';
import { createSession, deleteSession } from '../accounts/sessions.ts';
import { describeDevice } from './device-label.ts';
import { writeSessionToken } from './session-cookie.ts';

export function startSession(event: RequestEvent, userId: string, passkeyId: string): void {
  const device = describeDevice(event.request.headers.get('user-agent'));
  const { database } = event.locals.context;
  const { session } = event.locals;
  // The browser forgets the previous one now, so it would stay valid without any use.
  if (session) deleteSession(database, session.user.id, session.id);
  writeSessionToken(event.cookies, createSession(database, { userId, passkeyId, device }));
}
