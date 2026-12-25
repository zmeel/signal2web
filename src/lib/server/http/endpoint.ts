import type { RequestEvent } from '@sveltejs/kit';
import type { z } from 'zod';
import type { AuditDetails } from '../accounts/audit-log.ts';
import { isRecentlyAuthenticated, type Session } from '../accounts/sessions.ts';
import { RequestError } from '../request-error.ts';
import { errorResponse } from './error-response.ts';

type Run<Event, Input> = (event: Event, input: Input) => unknown;

/** Turns a function into a JSON endpoint, with validated input and predictable errors. */
export function endpoint<Event extends RequestEvent, Input>(
  schema: z.ZodType<Input>,
  run: Run<Event, Input>
): (event: Event) => Promise<Response> {
  return (event) => respond(async () => run(event, await parseBody(event.request, schema)));
}

export function endpointWithoutInput<Event extends RequestEvent>(
  run: (event: Event) => unknown
): (event: Event) => Promise<Response> {
  return (event) => respond(() => run(event));
}

/** Runs a handler and turns expected refusals into error responses. */
export async function respond(run: () => unknown): Promise<Response> {
  try {
    const result = await run();
    return result instanceof Response ? result : Response.json(result ?? {});
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error);
    throw error;
  }
}

/** Far more than any JSON request needs; only file uploads, which are streamed, are larger. */
const maximumJsonSize = 512 * 1024;

async function readSmallBody(request: Request): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > maximumJsonSize) throw new RequestError('invalid_request');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function parseBody<Input>(request: Request, schema: z.ZodType<Input>): Promise<Input> {
  const isJson = request.headers.get('content-type')?.startsWith('application/json');
  const body: unknown = isJson ? parseJson(await readSmallBody(request)) : undefined;
  const result = schema.safeParse(body);
  if (!result.success) throw new RequestError('invalid_request');
  return result.data;
}

export function requireSession({ locals }: RequestEvent): Session {
  if (!locals.session) throw new RequestError('sign_in_required');
  return locals.session;
}

export function requireRecentSignIn(event: RequestEvent): Session {
  const session = requireSession(event);
  if (!isRecentlyAuthenticated(session)) throw new RequestError('recent_sign_in_required');
  return session;
}

/** Audit details for something users do to their own account. */
export function ownAudit(event: RequestEvent, userId: string): AuditDetails {
  return { actorId: userId, subjectId: userId, clientAddress: event.locals.clientAddress };
}

/** Audit details for something an administrator does; the subject is added later. */
export function adminAudit(event: RequestEvent): AuditDetails {
  const { user } = requireRecentSignIn(event);
  return { actorId: user.id, clientAddress: event.locals.clientAddress };
}
