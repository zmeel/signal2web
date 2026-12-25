import type { RequestEvent } from '@sveltejs/kit';
import type { PagePosition } from '../messaging/messages.ts';
import { RequestError } from '../request-error.ts';
import { pagePosition } from './schemas.ts';

/** Reads where a page of messages has to start. Absent means at the newest message. */
export function requestedPosition({ url }: RequestEvent): PagePosition | undefined {
  const position = pagePosition.safeParse(url.searchParams.get('before') ?? undefined);
  if (!position.success) throw new RequestError('invalid_request');
  return position.data;
}
