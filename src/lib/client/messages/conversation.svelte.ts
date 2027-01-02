import {
  positionOf,
  type Direction,
  type Mailbox,
  type MailboxListener,
  type OpenedPage
} from './mailbox.svelte.ts';
import type { Message } from './open-sealed.ts';

/** How far to look back for a quoted message before giving up: about 1000 messages. */
const maximumLookback = 20;

/** Which messages belong together on the screen. */
export interface MessageSource {
  readonly path: string;
  readonly includes: (message: Message) => boolean;
}

export function messagesOf(chatId: string): MessageSource {
  const includes = (message: Message) => message.chatId === chatId && !message.isArchived;
  return { path: `/api/chats/${chatId}/messages`, includes };
}

/** Archived messages of all chats together. */
export const archivedMessages: MessageSource = {
  path: '/api/messages?archived',
  includes: ({ isArchived }) => isArchived
};

/** Part of a chat, which grows while somebody reads. */
export interface MessageList {
  /** Oldest first. */
  readonly messages: readonly Message[];
  /** Where the messages before these ones start. Null when there are none. */
  readonly older: string | null;
  /** The same for the messages after them. */
  readonly newer: string | null;
  loadOlder(): Promise<void>;
  /** Returns a function that shows them, so that the page can keep its place at that moment. */
  loadNewer(): Promise<() => void>;
  find(messageId: string): Message | undefined;
  /** Loads older messages until the given one is there. Returns whether it was found. */
  reach(messageId: string): Promise<boolean>;
}

/** The messages of an opened chat or of the archive, oldest first. */
export class Conversation implements MailboxListener, MessageList {
  messages = $state.raw<readonly Message[]>([]);
  older = $state<string | null>(null);
  /** Only when starting further back. */
  newer = $state<string | null>(null);
  isLoaded = $state(false);

  readonly ids = $derived(this.messages.map(({ messageId }) => messageId));

  /** Messages that arrived while newer ones were still being loaded. */
  #arrived: readonly Message[] = [];
  readonly #mailbox: Mailbox;
  readonly #source: MessageSource;

  constructor(mailbox: Mailbox, source: MessageSource) {
    this.#mailbox = mailbox;
    this.#source = source;
  }

  async loadNewest(): Promise<void> {
    const { messages, next } = await this.#load(null);
    // Only a page that connects to the known messages leaves no gap.
    const isConnected = messages.some(({ messageId }) => this.find(messageId));
    if (!isConnected) {
      this.messages = [];
      this.older = next;
    }
    this.newer = null;
    this.#add(messages);
    this.isLoaded = true;
  }

  async loadOlder(): Promise<void> {
    if (!this.older) return;
    const { messages, next } = await this.#load(this.older);
    this.#add(messages);
    this.older = next;
  }

  async loadNewer(): Promise<() => void> {
    if (!this.newer) return () => undefined;
    this.#arrived = [];
    const { messages, next } = await this.#load(this.newer, 'after');
    return () => {
      this.#add(messages);
      this.newer = next;
      // At the end of the chat, what arrived in the meantime comes right after it.
      if (!next) this.#add(this.#arrived.filter((message) => !this.#isBeyond(message)));
    };
  }

  /** Shows a message with what came before and after it, or else the newest messages. */
  async startFrom(message: Message | undefined): Promise<void> {
    if (!message) return this.loadNewest();
    this.#add([message]);
    this.older = positionOf(message);
    this.newer = positionOf(message);
    const [showNewer] = await Promise.all([this.loadNewer(), this.loadOlder()]);
    showNewer();
    this.isLoaded = true;
  }

  find(messageId: string): Message | undefined {
    return this.messages.find((message) => message.messageId === messageId);
  }

  async reach(messageId: string): Promise<boolean> {
    for (let page = 0; page < maximumLookback; page += 1) {
      if (this.find(messageId)) return true;
      if (!this.older) return false;
      await this.loadOlder();
    }
    return false;
  }

  onMessage = (message: Message): void => {
    if (!this.#source.includes(message)) {
      // Such as a message that has just been archived.
      this.onRemoval(({ messageId }) => messageId === message.messageId);
      return;
    }
    // A message that is not shown yet comes with its own page.
    if (this.#isBeyond(message)) {
      this.#arrived = [...this.#arrived, message];
      return;
    }
    this.#add([message]);
  };

  #isBeyond({ sentAt }: Message): boolean {
    const [oldest, newest] = [this.messages[0], this.messages.at(-1)];
    if (!oldest || !newest) return false;
    return this.older && sentAt < oldest.sentAt ? true : !!this.newer && sentAt > newest.sentAt;
  }

  onRemoval = (isRemoved: (message: Message) => boolean): void => {
    this.#arrived = this.#arrived.filter((message) => !isRemoved(message));
    if (!this.messages.some(isRemoved)) return;
    this.messages = this.messages.filter((message) => !isRemoved(message));
  };

  /** Loads what is on the screen again, since messages may have been added or deleted. */
  onReconnect = async (): Promise<void> => {
    if (!this.isLoaded) return;
    const known = this.messages;
    const { messages, next } = await this.#loadBackTo(known[0]?.sentAt ?? Infinity);
    // Messages that arrived live in the meantime are kept.
    this.messages = this.messages.filter((message) => !known.includes(message));
    this.#add(messages);
    this.older = next;
  };

  async #loadBackTo(sentAt: number): Promise<OpenedPage> {
    const newest = this.messages.at(-1);
    // Just after the newest message on the screen, so that it is included.
    const start =
      this.newer && newest ? positionOf({ ...newest, sentAt: newest.sentAt + 1 }) : null;
    let { messages, next } = await this.#load(start);
    for (let page = 1; next && page < maximumLookback; page += 1) {
      if ((messages.at(-1)?.sentAt ?? 0) < sentAt) break;
      const added = await this.#load(next);
      messages = [...messages, ...added.messages];
      next = added.next;
    }
    return { messages, next };
  }

  #load(position: string | null, direction?: Direction): Promise<OpenedPage> {
    return this.#mailbox.loadPage(this.#source.path, position, direction);
  }

  /** The same message can arrive twice: live, and as part of a page. */
  #add(added: readonly Message[]): void {
    const isAdded = (id: string) => added.some(({ messageId }) => messageId === id);
    const others = this.messages.filter(({ messageId }) => !isAdded(messageId));
    this.messages = [...others, ...added].toSorted((a, b) => a.sentAt - b.sentAt);
  }
}
