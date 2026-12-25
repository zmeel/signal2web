import { requireSession, respond } from '#lib/server/http/endpoint.ts';
import { ownsAttachment } from '#lib/server/messaging/attachments.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

/** Sends the file as stored: encrypted. Only the owner's browser can open it. */
export const GET: RequestHandler = (event) =>
  respond(async () => {
    const { user } = requireSession(event);
    const { database, attachmentFiles } = event.locals.context;
    const { id } = event.params;
    if (!ownsAttachment(database, user.id, id)) throw new RequestError('not_found');
    const size = await attachmentFiles.sizeOf(user.id, id);
    if (size === undefined) throw new RequestError('not_found');
    const headers = {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment',
      'content-length': String(size)
    };
    return new Response(attachmentFiles.read(user.id, id), { headers });
  });
