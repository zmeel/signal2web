import { receiveUpload } from '#lib/server/http/file-upload.ts';
import { encryptToDisk } from '#lib/server/messaging/encrypt-to-disk.ts';
import type { RequestHandler } from './$types';

/** Takes a file that will be sent with the next message. */
export const POST: RequestHandler = (event) =>
  receiveUpload(event, async (context, userId, source) => {
    const { file, record } = await encryptToDisk(context, userId, source);
    return { record, answer: file };
  });
