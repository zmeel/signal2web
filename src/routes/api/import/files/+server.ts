import { receiveUpload } from '#lib/server/http/file-upload.ts';
import { storeEncrypted } from '#lib/server/messaging/encrypt-to-disk.ts';
import type { RequestHandler } from './$types';

/** Takes a file of an older message, which the browser has encrypted already. */
export const POST: RequestHandler = (event) =>
  receiveUpload(event, async (context, userId, source) => {
    const record = await storeEncrypted(context, userId, source);
    return { record, answer: { id: record.id } };
  });
