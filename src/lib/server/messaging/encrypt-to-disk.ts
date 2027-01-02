import { encryptedSize, maximumFileSize } from '../../shared/attachment-format.ts';
import type { StoredFile } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { encodeBytes } from '../http/encoding.ts';
import { createFileKey, encryptFile } from '../security/sealing.ts';
import { createId } from '../security/tokens.ts';
import type { AttachmentFiles } from '../storage/attachment-files.ts';
import { usedStorage, type StoredAttachment } from './attachments.ts';

export class LimitError extends Error {
  readonly reason: 'too_large' | 'storage_full';

  constructor(reason: LimitError['reason']) {
    super(reason);
    this.reason = reason;
  }
}

/** Bytes of each user that are being written now, which the database does not know of yet. */
const inProgress = new Map<string, number>();

function countInProgress(userId: string, size: number): number {
  const total = (inProgress.get(userId) ?? 0) + size;
  if (total > 0) inProgress.set(userId, total);
  else inProgress.delete(userId);
  return total;
}

/** How much the user may still store, with everything that is in progress left out. */
function freeStorage({ database, config }: AppContext, userId: string): number {
  return config.storagePerUser - usedStorage(database, userId);
}

/** An announced size can be wrong, so the real number of bytes is counted. */
class LimitedSource {
  readonly #context: AppContext;
  readonly #userId: string;
  readonly #maximum: number;
  #total = 0;

  constructor(context: AppContext, userId: string, maximum: number) {
    this.#context = context;
    this.#userId = userId;
    this.#maximum = maximum;
  }

  async *read(source: AsyncIterable<Uint8Array>) {
    const free = freeStorage(this.#context, this.#userId);
    for await (const chunk of source) {
      this.#total += chunk.length;
      const together = countInProgress(this.#userId, chunk.length);
      if (this.#total > this.#maximum) throw new LimitError('too_large');
      if (together > free) throw new LimitError('storage_full');
      yield chunk;
    }
    // Other files may have been stored since the start.
    const isTooMuch = countInProgress(this.#userId, 0) > freeStorage(this.#context, this.#userId);
    if (isTooMuch) throw new LimitError('storage_full');
  }

  finish(): void {
    countInProgress(this.#userId, -this.#total);
  }
}

/** Stores a file without ever writing a readable byte. Only the caller learns its key. */
export async function encryptToDisk(
  context: AppContext,
  userId: string,
  source: AsyncIterable<Uint8Array>
): Promise<{ file: StoredFile; record: StoredAttachment }> {
  const key = createFileKey();
  const limited = new LimitedSource(context, userId, maximumFileSize);
  const encrypted = encryptFile(limited.read(source), key);
  const record = await write(context.attachmentFiles, userId, limited, encrypted);
  return { file: { id: record.id, key: encodeBytes(key) }, record };
}

/** For a file that the browser has encrypted in the same way, with a key it keeps. */
export function storeEncrypted(
  context: AppContext,
  userId: string,
  source: AsyncIterable<Uint8Array>,
  files = context.attachmentFiles
): Promise<StoredAttachment> {
  const limited = new LimitedSource(context, userId, encryptedSize(maximumFileSize));
  return write(files, userId, limited, limited.read(source));
}

async function write(
  files: AttachmentFiles,
  userId: string,
  limited: LimitedSource,
  encrypted: AsyncIterable<Uint8Array>
): Promise<StoredAttachment> {
  const id = createId();
  try {
    await files.write(userId, id, encrypted);
  } catch (error) {
    await files.delete(userId, id);
    throw error;
  } finally {
    limited.finish();
  }
  const size = (await files.sizeOf(userId, id)) ?? 0;
  return { id, userId, size };
}
