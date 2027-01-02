import { requireSession, respond } from '#lib/server/http/endpoint.ts';
import { storeBody } from '#lib/server/http/file-upload.ts';
import { addWhatsAppFile } from '#lib/server/whatsapp/chats.ts';
import type { RequestHandler } from './$types';

/** Takes one file, as the raw request body, which the browser has encrypted already. */
export const POST: RequestHandler = (event) =>
  respond(async () => {
    const { user } = requireSession(event);
    const id = await storeBody(event.request, (source) =>
      addWhatsAppFile(event.locals.context, user.id, event.params.id, source)
    );
    return { id };
  });
