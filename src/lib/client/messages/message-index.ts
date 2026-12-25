import type { Message } from './open-sealed.ts';

const maximumResults = 100;

/** Ignores case and accents, so "zoe" finds "Zoë". */
export function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

function byNewest(a: Message, b: Message): number {
  return b.sentAt - a.sentAt || (a.messageId < b.messageId ? 1 : -1);
}

/** Opened messages in memory, with their text prepared for searching. */
export class MessageIndex {
  readonly #entries = new Map<string, { message: Message; folded: string }>();

  get size(): number {
    return this.#entries.size;
  }

  /** Replaces an earlier version of the same message. */
  remember(message: Message): void {
    const names = message.attachments.map(({ name }) => name);
    const folded = fold([message.text, ...names].join('\n'));
    this.#entries.set(message.messageId, { message, folded });
  }

  forget(isRemoved: (message: Message) => boolean): void {
    for (const [id, { message }] of this.#entries) {
      if (isRemoved(message)) this.#entries.delete(id);
    }
  }

  clear(): void {
    this.#entries.clear();
  }

  /** Finds messages that contain all words, newest first. */
  find(query: string): Message[] {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const matches = [...this.#entries.values()].filter(({ folded }) =>
      words.every((word) => folded.includes(word))
    );
    const messages = matches.map(({ message }) => message).toSorted(byNewest);
    return messages.slice(0, maximumResults);
  }

  /** The messages of a source from the newest back to the given one, newest first. */
  backTo({ sentAt }: Message, includes: (message: Message) => boolean): Message[] {
    const all = [...this.#entries.values()].map(({ message }) => message);
    return all.filter((one) => one.sentAt >= sentAt && includes(one)).toSorted(byNewest);
  }
}
