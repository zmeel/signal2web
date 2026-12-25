import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { pagePosition } from '#lib/server/http/schemas.ts';
import { findChat } from '#lib/server/messaging/chats.ts';
import { listMessages } from '#lib/server/messaging/messages.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { database } = event.locals.context;
  const position = pagePosition.safeParse(event.url.searchParams.get('before') ?? undefined);
  if (!position.success) throw new RequestError('invalid_request');
  if (!findChat(database, user.id, event.params.id)) throw new RequestError('not_found');
  return listMessages(database, user.id, event.params.id, position.data);
});
