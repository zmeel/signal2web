import { requireSession } from '#lib/server/http/endpoint.ts';
import { openEventStream } from '#lib/server/http/event-stream.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
  openEventStream(event.locals.context, requireSession(event));
