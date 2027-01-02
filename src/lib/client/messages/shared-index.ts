import type { AttachmentContent } from '#lib/shared/messages.ts';
import { claimsToBeMedia } from './media.ts';
import type { Message } from './open-sealed.ts';
import { splitLinks } from './safe-text.ts';

export interface SharedFile {
  readonly key: string;
  readonly message: Message;
  readonly attachment: AttachmentContent;
}

export interface SharedLink {
  readonly key: string;
  readonly message: Message;
  readonly address: string;
}

/** What was shared in one message. */
export interface Shared {
  readonly message: Message;
  readonly media: readonly SharedFile[];
  readonly files: readonly SharedFile[];
  readonly links: readonly SharedLink[];
}

/** Everything that was shared in a chat, newest first. */
export interface SharedList {
  readonly media: readonly SharedFile[];
  readonly files: readonly SharedFile[];
  readonly links: readonly SharedLink[];
  readonly isComplete: boolean;
  /** How many messages have been looked at so far. */
  readonly checked: number;
}

/** Sound is listed with the files, because there is nothing to see. */
function isVisible({ attachment: { contentType } }: SharedFile): boolean {
  return claimsToBeMedia(contentType) && !contentType.startsWith('audio/');
}

function findShared(message: Message): Shared {
  const { messageId, attachments, text } = message;
  const all = attachments
    .map((attachment, index) => ({ key: `${messageId}/${index}`, message, attachment }))
    // There is nothing to open or save when the file itself is missing.
    .filter(({ attachment }) => attachment.stored);
  const addresses = new Set(splitLinks(text).flatMap(({ link }) => link ?? []));
  return {
    message,
    media: all.filter(isVisible),
    files: all.filter((file) => !isVisible(file)),
    links: [...addresses].map((address) => ({ key: `${messageId}/${address}`, message, address }))
  };
}

function byNewest({ message: a }: Shared, { message: b }: Shared): number {
  return b.sentAt - a.sentAt || (a.messageId < b.messageId ? 1 : -1);
}

/** Remembers what was shared in the messages of a chat, and forgets the messages themselves. */
export class SharedIndex {
  readonly #found = new Map<string, Shared>();
  /** The messages that still exist, as far as the latest round of loading knows. */
  readonly #seen = new Set<string>();

  /** How many messages this round of loading has looked at. */
  get checked(): number {
    return this.#seen.size;
  }

  startRound(): void {
    this.#seen.clear();
  }

  /** What did not come by in this round must have been deleted. */
  finishRound(): void {
    this.forget(({ messageId }) => !this.#seen.has(messageId));
  }

  /** Replaces what was known about the same messages. */
  remember(messages: readonly Message[]): void {
    for (const message of messages) {
      const shared = findShared(message);
      this.#seen.add(message.messageId);
      const amount = shared.media.length + shared.files.length + shared.links.length;
      if (amount > 0) this.#found.set(message.messageId, shared);
      else this.#found.delete(message.messageId);
    }
  }

  forget(isRemoved: (message: Message) => boolean): void {
    for (const [id, { message }] of this.#found) {
      if (isRemoved(message)) this.#found.delete(id);
    }
  }

  list(): Shared[] {
    return [...this.#found.values()].toSorted(byNewest);
  }
}
