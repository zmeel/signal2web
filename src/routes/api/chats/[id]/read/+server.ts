import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { readMark } from '#lib/server/http/schemas.ts';
import { readChat } from '#lib/server/messaging/read.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(readMark, (event, mark) => {
  const { user } = requireSession(event);
  readChat(event.locals.context, user.id, event.params.id, mark);
});
