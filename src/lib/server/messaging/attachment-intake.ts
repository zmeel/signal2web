import type { AttachmentContent } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { encodeBytes } from '../http/encoding.ts';
import { describeError, log } from '../logger.ts';
import { createFileKey, encryptFile } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import type { IncomingAttachment } from '../signal/gateway.ts';
import { usedStorage, type StoredAttachment } from './attachments.ts';

/** Signal's own limit for attachments is about 100 MB. */
const maximumSize = 110 * 1024 * 1024;

export interface ReceivedAttachment {
  readonly content: AttachmentContent;
  readonly stored?: StoredAttachment;
}

class LimitError extends Error {
  readonly reason: 'too_large' | 'storage_full';

  constructor(reason: LimitError['reason']) {
    super(reason);
    this.reason = reason;
  }
}

/** The announced size comes from the sender, so the real number of bytes is counted. */
async function* enforceLimits(source: AsyncIterable<Uint8Array>, free: number) {
  let total = 0;
  for await (const chunk of source) {
    total += chunk.length;
    if (total > maximumSize) throw new LimitError('too_large');
    if (total > free) throw new LimitError('storage_full');
    yield chunk;
  }
}

/**
 * Encrypts one attachment to disk. A file that cannot be stored must not cost the
 * user the message itself, so the reason is recorded in its place.
 */
export async function receiveAttachment(
  context: AppContext,
  userId: string,
  incoming: IncomingAttachment
): Promise<ReceivedAttachment> {
  const { name, contentType, size } = incoming;
  const description = { name, contentType, size };
  try {
    const { id, key, storedSize } = await encryptToDisk(context, userId, incoming);
    const content = { ...description, stored: { id, key: encodeBytes(key) } };
    return { content, stored: { id, userId, size: storedSize } };
  } catch (error) {
    if (error instanceof LimitError) return { content: { ...description, missing: error.reason } };
    log('attachment_failed', describeError(error));
    return { content: { ...description, missing: 'unavailable' } };
  }
}

async function encryptToDisk(
  { signal, attachmentFiles, database, config }: AppContext,
  userId: string,
  incoming: IncomingAttachment
) {
  const free = config.storagePerUser - usedStorage(database, userId);
  const source = enforceLimits(signal.readAttachment(incoming.id), free);
  const id = createId();
  const key = createFileKey();
  try {
    await attachmentFiles.write(userId, id, encryptFile(source, key));
  } catch (error) {
    await attachmentFiles.delete(userId, id);
    throw error;
  }
  return { id, key, storedSize: (await attachmentFiles.sizeOf(userId, id)) ?? 0 };
}
