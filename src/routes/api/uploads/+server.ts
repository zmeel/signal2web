import { requireSession, respond } from '#lib/server/http/endpoint.ts';
import { insertUpload } from '#lib/server/messaging/attachments.ts';
import { encryptToDisk, LimitError } from '#lib/server/messaging/encrypt-to-disk.ts';
import { findSignalAccount } from '#lib/server/messaging/signal-accounts.ts';
import { RequestError } from '#lib/server/request-error.ts';
import type { RequestHandler } from './$types';

/** Takes one file, as the raw request body, that will be sent with the next message. */
export const POST: RequestHandler = (event) =>
  respond(async () => {
    const { user } = requireSession(event);
    const { context } = event.locals;
    const { database, masterKey } = context;
    if (!findSignalAccount(database, masterKey, user.id)) throw new RequestError('not_found');
    const body = event.request.body ?? new Blob([]).stream();
    try {
      const { file, record } = await encryptToDisk(context, user.id, body);
      insertUpload(database, record);
      return file;
    } catch (error) {
      throw error instanceof LimitError ? new RequestError(error.reason) : error;
    }
  });
