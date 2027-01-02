import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { headerSize } from '../../shared/attachment-format.ts';
import { hour } from '../security/durations.ts';

const safeId = /^[\w-]{22}$/;

/** Keeps encrypted files on disk, in one folder per user. */
export class AttachmentFiles {
  readonly #root: string;

  constructor(dataDirectory: string, folder: 'attachments' | 'whatsapp') {
    this.#root = join(dataDirectory, folder);
  }

  async write(userId: string, id: string, content: AsyncIterable<Uint8Array>): Promise<void> {
    await mkdir(this.#path(userId), { recursive: true });
    // "wx" refuses to overwrite, so two attachments can never share a file.
    const file = createWriteStream(this.#path(userId, id), { flags: 'wx' });
    await pipeline(Readable.from(content), file);
  }

  read(userId: string, id: string): ReadableStream<Uint8Array> {
    const stream = createReadStream(this.#path(userId, id));
    return Readable.toWeb(stream) as ReadableStream<Uint8Array>;
  }

  /** Splits off the header, which decryption needs first. */
  async openEncrypted(userId: string, id: string) {
    const path = this.#path(userId, id);
    const header = await buffer(createReadStream(path, { end: headerSize - 1 }));
    return { header, body: createReadStream(path, { start: headerSize }) };
  }

  async sizeOf(userId: string, id: string): Promise<number | undefined> {
    const details = await stat(this.#path(userId, id)).catch(() => undefined);
    return details?.size;
  }

  async delete(userId: string, id: string): Promise<void> {
    await rm(this.#path(userId, id), { force: true });
  }

  async deleteAll(userId: string): Promise<void> {
    await rm(this.#path(userId), { recursive: true, force: true });
  }

  /**
   * Removes files without a record. They can remain if the app stops halfway through
   * storing or deleting. Recent files are skipped, because their record may be coming.
   */
  async deleteUnknown(isKnown: (userId: string, id: string) => boolean): Promise<void> {
    for (const { userId, id, createdAt } of await this.list()) {
      const isRecent = createdAt > Date.now() - hour;
      if (!isRecent && !isKnown(userId, id)) await this.delete(userId, id);
    }
  }

  async list(): Promise<{ userId: string; id: string; createdAt: number }[]> {
    const options = { recursive: true, withFileTypes: true } as const;
    const entries = await readdir(this.#root, options).catch(() => []);
    const files = entries.filter((entry) => entry.isFile());
    return Promise.all(
      files.map(async ({ parentPath, name }) => {
        const { mtimeMs } = await stat(join(parentPath, name));
        return { userId: parentPath.slice(this.#root.length + 1), id: name, createdAt: mtimeMs };
      })
    );
  }

  /** IDs always come from our own database; this check is a second line of defence. */
  #path(...ids: string[]): string {
    if (!ids.every((id) => safeId.test(id))) throw new Error('Unexpected attachment path');
    return join(this.#root, ...ids);
  }
}
