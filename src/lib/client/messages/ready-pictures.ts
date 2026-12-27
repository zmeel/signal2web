import type { AttachmentContent } from '#lib/shared/messages.ts';
import type { Previews } from './previews.ts';

interface Picture {
  /** Nothing if the browser cannot show this kind of file. */
  readonly image: Promise<HTMLImageElement | undefined>;
  readonly release: () => void;
}

/**
 * The picture on the screen and the ones next to it, ready to be painted. That way, one can
 * take the place of another without a moment in which there is nothing.
 */
export class ReadyPictures {
  readonly #previews: Previews;
  readonly #pictures = new Map<string, Picture>();
  readonly #ready = new Map<string, HTMLImageElement>();

  constructor(previews: Previews) {
    this.#previews = previews;
  }

  /** Prepares these pictures, and lets go of all others. */
  keepOnly(attachments: readonly AttachmentContent[]): void {
    const ids = new Set(attachments.map(({ stored }) => stored?.id));
    for (const [id, { release }] of this.#pictures) {
      if (ids.has(id)) continue;
      this.#pictures.delete(id);
      this.#ready.delete(id);
      release();
    }
    // Whoever asks for a picture hears about a failure. Preparing it is only an attempt.
    for (const one of attachments) this.get(one).catch(() => undefined);
  }

  /** Only if it can be painted right now. */
  findReady({ stored }: AttachmentContent): HTMLImageElement | undefined {
    return stored && this.#ready.get(stored.id);
  }

  async get(attachment: AttachmentContent): Promise<HTMLImageElement | undefined> {
    const { stored } = attachment;
    if (!stored) return undefined;
    const picture = this.#pictures.get(stored.id) ?? this.#prepare(attachment);
    this.#pictures.set(stored.id, picture);
    try {
      return await picture.image;
    } catch (error) {
      // The next time is another chance.
      if (this.#pictures.get(stored.id) === picture) this.#pictures.delete(stored.id);
      throw error;
    }
  }

  #prepare({ name, stored }: AttachmentContent): Picture {
    const loading = new AbortController();
    const image = new Image();
    image.alt = name;
    // Together with decoding in advance, this paints it at once.
    image.decoding = 'sync';
    const prepare = async () => {
      const blob = stored && (await this.#previews.get(stored, loading.signal, 'first'));
      if (!blob || loading.signal.aborted) return undefined;
      image.src = URL.createObjectURL(blob);
      await image.decode();
      if (!loading.signal.aborted) this.#ready.set(stored.id, image);
      return image;
    };
    const release = () => {
      loading.abort();
      URL.revokeObjectURL(image.src);
    };
    return { image: prepare(), release };
  }
}
