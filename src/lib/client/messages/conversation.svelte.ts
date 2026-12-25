import type { Mailbox, MailboxListener, OpenedPage } from './mailbox.svelte.ts';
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

/** The messages of an opened chat or of the archive, oldest first. */
export class Conversation implements MailboxListener {
  messages = $state.raw<readonly Message[]>([]);
  older = $state<string | null>(null);
  isLoaded = $state(false);

  readonly ids = $derived(this.messages.map(({ messageId }) => messageId));

  readonly #mailbox: Mailbox;
  readonly #source: MessageSource;

  constructor(mailbox: Mailbox, source: MessageSource) {
    this.#mailbox = mailbox;
    this.#source = source;
  }

  async loadNewest(): Promise<void> {
    const { messages, older } = await this.#load(null);
    // Only a page that connects to the known messages leaves no gap.
    const isConnected = messages.some(({ messageId }) => this.find(messageId));
    if (!isConnected) {
      this.messages = [];
      this.older = older;
    }
    this.#add(messages);
    this.isLoaded = true;
  }

  async loadOlder(): Promise<void> {
    if (!this.older) return;
    const { messages, older } = await this.#load(this.older);
    this.#add(messages);
    this.older = older;
  }

  /** Starts with messages that searching has already opened, and adds what came before. */
  async startFrom(known: readonly Message[]): Promise<void> {
    const oldest = known.at(-1);
    if (!oldest) return this.loadNewest();
    this.#add(known);
    this.older = `${oldest.sentAt}.${oldest.messageId}`;
    await this.loadOlder();
    this.isLoaded = true;
  }

  find(messageId: string): Message | undefined {
    return this.messages.find((message) => message.messageId === messageId);
  }

  /** Loads older messages until the given one is there. Returns whether it was found. */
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
    const [oldest] = this.messages;
    // A change to an older message that is not shown yet; it comes with its own page.
    if (this.older && oldest && message.sentAt < oldest.sentAt) return;
    this.#add([message]);
  };

  onRemoval = (isRemoved: (message: Message) => boolean): void => {
    if (!this.messages.some(isRemoved)) return;
    this.messages = this.messages.filter((message) => !isRemoved(message));
  };

  /** Loads what is on the screen again, since messages may have been added or deleted. */
  onReconnect = async (): Promise<void> => {
    if (!this.isLoaded) return;
    const known = this.messages;
    const { messages, older } = await this.#loadBackTo(known[0]?.sentAt ?? Infinity);
    // Messages that arrived live in the meantime are kept.
    this.messages = this.messages.filter((message) => !known.includes(message));
    this.#add(messages);
    this.older = older;
  };

  async #loadBackTo(sentAt: number): Promise<OpenedPage> {
    let { messages, older } = await this.#load(null);
    for (let page = 1; older && page < maximumLookback; page += 1) {
      if ((messages.at(-1)?.sentAt ?? 0) < sentAt) break;
      const next = await this.#load(older);
      messages = [...messages, ...next.messages];
      older = next.older;
    }
    return { messages, older };
  }

  #load(before: string | null): Promise<OpenedPage> {
    return this.#mailbox.loadPage(this.#source.path, before);
  }

  /** The same message can arrive twice: live, and as part of a page. */
  #add(added: readonly Message[]): void {
    const isAdded = (id: string) => added.some(({ messageId }) => messageId === id);
    const others = this.messages.filter(({ messageId }) => !isAdded(messageId));
    this.messages = [...others, ...added].toSorted((a, b) => a.sentAt - b.sentAt);
  }
}
