import type { RequestEvent } from '@sveltejs/kit';
import type { PageStart, PagePosition } from '../messaging/messages.ts';
import { RequestError } from '../request-error.ts';
import { pagePosition } from './schemas.ts';

function readPosition({ url }: RequestEvent, name: string): PagePosition | undefined {
  const position = pagePosition.safeParse(url.searchParams.get(name) ?? undefined);
  if (!position.success) throw new RequestError('invalid_request');
  return position.data;
}

/** Reads where a page of messages has to start. Absent means at the newest message. */
export function requestedStart(event: RequestEvent): PageStart {
  return { before: readPosition(event, 'before'), after: readPosition(event, 'after') };
}
