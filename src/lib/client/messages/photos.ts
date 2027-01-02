import type { PhotoContent } from '#lib/shared/messages.ts';
import { ApiError } from '../api.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { decode, loadSodium } from '../keys/sodium.ts';
import { PacedQueue } from '../paced-queue.ts';
import { detectMedia } from './media.ts';
import { openSealedBytes, requireSame } from './open-sealed.ts';

/** After a restart, the server needs a while to find out who has a photo. */
const retryDelays = [5_000, 15_000, 60_000];

/** Photos of contacts and groups. They stay in memory only, until the page is closed. */
export class Photos {
  readonly #keyPair: KeyPair;
  /** A few at a time, so that messages do not have to wait for them. */
  readonly #queue = new PacedQueue({ atOnce: 3, perMinute: 600 });
  readonly #found = new Map<string, Promise<string | undefined>>();
  readonly #ready = new Map<string, string>();
  readonly #end = new AbortController();

  constructor(keyPair: KeyPair) {
    this.#keyPair = keyPair;
  }

  /** Gives an address for the picture, or nothing for somebody without a photo. */
  find(address: string): Promise<string | undefined> {
    const known = this.#found.get(address);
    if (known) return known;
    const search = this.#search(address);
    this.#found.set(address, search);
    return search;
  }

  /** Only if there is no need to wait for it. */
  findReady(address: string): string | undefined {
    return this.#ready.get(address);
  }

  release(): void {
    this.#end.abort();
    for (const url of this.#ready.values()) URL.revokeObjectURL(url);
  }

  async #search(address: string): Promise<string | undefined> {
    for (const delay of retryDelays) {
      try {
        return await this.#fetch(address);
      } catch {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    // The letters that take its place are fine. The next time that it is needed, it tries again.
    this.#found.delete(address);
    return undefined;
  }

  async #fetch(address: string): Promise<string | undefined> {
    const work = () => fetchPhoto(address, this.#keyPair);
    // What came into view last goes first.
    const photo = await this.#queue.add(work, this.#end.signal, 'first');
    if (!photo || this.#end.signal.aborted) return undefined;
    const url = URL.createObjectURL(photo);
    this.#ready.set(address, url);
    return url;
  }
}

async function fetchPhoto(address: string, keyPair: KeyPair): Promise<Blob | undefined> {
  const response = await fetch('/api/photos', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ address })
  });
  if (!response.ok) throw new ApiError('unavailable');
  if (response.status === 204) return undefined;
  const sealed = new Uint8Array(await response.arrayBuffer());
  const content = await openSealedBytes<PhotoContent>(sealed, keyPair);
  requireSame(address, content.address);
  return toPicture(new Uint8Array(decode(await loadSodium(), content.image)));
}

/** Somebody else chose the file, so it is only used if it really is a picture. */
function toPicture(image: Uint8Array<ArrayBuffer>): Blob | undefined {
  const media = detectMedia(image);
  return media?.kind === 'image' ? new Blob([image], { type: media.type }) : undefined;
}
