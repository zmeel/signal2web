import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { readMark } from '#lib/server/http/schemas.ts';
import { markRead, requireChat } from '#lib/server/messaging/chats.ts';
import { publish } from '#lib/server/messaging/publish.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = endpoint(readMark, (event, { until }) => {
  const { user } = requireSession(event);
  const { context } = event.locals;
  const { id } = requireChat(context.database, user.id, event.params.id);
  markRead(context.database, user.id, id, until);
  // The user may have the app open elsewhere, where the chat still shows as unread.
  publish(context, user.id, { chats: [id] });
});
