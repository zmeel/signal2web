import type { AppContext } from '#lib/server/app-context.ts';
import { requireSession, respond } from '#lib/server/http/endpoint.ts';
import { ownsAttachment } from '#lib/server/messaging/attachments.ts';
import { ownsWhatsAppFile } from '#lib/server/whatsapp/chats.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { AttachmentFiles } from '#lib/server/storage/attachment-files.ts';
import type { RequestHandler } from './$types';

/** Returns nothing for a file that does not exist, or belongs to someone else. */
function findFolder(context: AppContext, userId: string, id: string): AttachmentFiles | undefined {
  const { database, attachmentFiles, whatsappFiles } = context;
  if (ownsAttachment(database, userId, id)) return attachmentFiles;
  return ownsWhatsAppFile(database, userId, id) ? whatsappFiles : undefined;
}

/** Sends the file as stored: encrypted. Only the owner's browser can open it. */
export const GET: RequestHandler = (event) =>
  respond(async () => {
    const { user } = requireSession(event);
    const { id } = event.params;
    const files = findFolder(event.locals.context, user.id, id);
    const size = await files?.sizeOf(user.id, id);
    if (!files || size === undefined) throw new RequestError('not_found');
    const headers = {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment',
      'content-length': String(size)
    };
    return new Response(files.read(user.id, id), { headers });
  });
