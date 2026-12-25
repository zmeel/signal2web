import { maximumFileSize } from '../../shared/attachment-format.ts';
import type { StoredFile } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { encodeBytes } from '../http/encoding.ts';
import { createFileKey, encryptFile } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import { usedStorage, type StoredAttachment } from './attachments.ts';

export class LimitError extends Error {
  readonly reason: 'too_large' | 'storage_full';

  constructor(reason: LimitError['reason']) {
    super(reason);
    this.reason = reason;
  }
}

/** An announced size can be wrong, so the real number of bytes is counted. */
async function* enforceLimits(source: AsyncIterable<Uint8Array>, free: number) {
  let total = 0;
  for await (const chunk of source) {
    total += chunk.length;
    if (total > maximumFileSize) throw new LimitError('too_large');
    if (total > free) throw new LimitError('storage_full');
    yield chunk;
  }
}

/** Stores a file without ever writing a readable byte. Only the caller learns its key. */
export async function encryptToDisk(
  { attachmentFiles, database, config }: AppContext,
  userId: string,
  source: AsyncIterable<Uint8Array>
): Promise<{ file: StoredFile; record: StoredAttachment }> {
  const free = config.storagePerUser - usedStorage(database, userId);
  const id = createId();
  const key = createFileKey();
  try {
    await attachmentFiles.write(userId, id, encryptFile(enforceLimits(source, free), key));
  } catch (error) {
    await attachmentFiles.delete(userId, id);
    throw error;
  }
  const size = (await attachmentFiles.sizeOf(userId, id)) ?? 0;
  return { file: { id, key: encodeBytes(key) }, record: { id, userId, size } };
}
