import type { StoredFile } from '#lib/shared/messages.ts';
import { PacedQueue, type Place } from '../paced-queue.ts';
import { fetchMedia } from './attachments.ts';

const maximumKept = 100 * 1024 * 1024;

/**
 * Pictures for a page with many of them. The server has no small versions, because it cannot
 * see them, so each one is fetched in full. The most recent ones stay in memory.
 */
export class Previews {
  /** Stays below what the server allows, so that opening a picture always works. */
  readonly #queue = new PacedQueue({ atOnce: 4, perMinute: 2400 });
  readonly #kept = new Map<string, Blob>();
  #size = 0;

  /** Gives nothing back when it is not a picture, or no longer wanted. */
  async get(file: StoredFile, signal: AbortSignal, place?: Place): Promise<Blob | undefined> {
    const kept = this.#kept.get(file.id);
    if (kept) {
      // Moves to the end, so that it is the last one to go.
      this.#kept.delete(file.id);
      this.#kept.set(file.id, kept);
      return kept;
    }
    const media = await this.#queue.add(() => fetchMedia(file), signal, place);
    if (media?.kind !== 'image') return undefined;
    this.#keep(file.id, media.blob);
    return media.blob;
  }

  #keep(id: string, blob: Blob): void {
    if (this.#kept.has(id)) return;
    this.#kept.set(id, blob);
    this.#size += blob.size;
    for (const [oldId, { size }] of this.#kept) {
      if (this.#size <= maximumKept) return;
      this.#kept.delete(oldId);
      this.#size -= size;
    }
  }
}
