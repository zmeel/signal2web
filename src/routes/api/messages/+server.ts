import type { RequestEvent } from '@sveltejs/kit';
import type { AppContext } from '#lib/server/app-context.ts';
import { endpointWithoutInput, requireSession } from '#lib/server/http/endpoint.ts';
import { requestedStart } from '#lib/server/http/message-page.ts';
import { requireChat } from '#lib/server/messaging/chats.ts';
import { listMessages, type MessageFilter } from '#lib/server/messaging/messages.ts';
import type { RequestHandler } from './$types';

/** Large pages, for what happens in the browser: searching, and collecting shared files. */
const pageSize = 500;

/** Only messages from the archive, or only those of one chat. Otherwise everything. */
function requestedFilter({ url }: RequestEvent, context: AppContext, userId: string) {
  const chatId = url.searchParams.get('chat');
  if (chatId === null) return url.searchParams.has('archived') ? { isArchived: true } : {};
  const { id } = requireChat(context.database, userId, chatId);
  return { chatId: id, isArchived: false } satisfies MessageFilter;
}

export const GET: RequestHandler = endpointWithoutInput((event) => {
  const { user } = requireSession(event);
  const { context } = event.locals;
  const filter = requestedFilter(event, context, user.id);
  const request = { ...filter, ...requestedStart(event), size: pageSize };
  return listMessages(context.database, user.id, request);
});
