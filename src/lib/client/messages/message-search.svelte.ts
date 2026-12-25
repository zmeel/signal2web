import { archivedMessages, messagesOf } from './conversation.svelte.ts';
import type { Mailbox, MailboxListener } from './mailbox.svelte.ts';
import { MessageIndex } from './message-index.ts';
import type { Message } from './open-sealed.ts';

/**
 * Searches all messages. The server cannot do this, because it cannot read them, so
 * the browser fetches and opens everything once. That starts with the first search
 * and shows results as they come in, newest first.
 */
export class MessageSearch implements MailboxListener {
  /** How many messages have been opened so far. */
  checked = $state(0);
  isComplete = $state(false);

  readonly #mailbox: Mailbox;
  readonly #index = new MessageIndex();
  /** Changes with every message, so results on screen are worked out again. */
  #version = $state(0);
  #loading: Promise<void> | undefined;

  constructor(mailbox: Mailbox) {
    this.#mailbox = mailbox;
  }

  /** Safe to call for every search; the work is done only once. */
  load(): Promise<void> {
    this.#loading ??= this.#loadAll().catch((error: unknown) => {
      this.#loading = undefined;
      throw error;
    });
    return this.#loading;
  }

  async #loadAll(): Promise<void> {
    let older: string | null = null;
    do {
      const page = await this.#mailbox.loadPage('/api/messages', older);
      this.#remember(page.messages);
      older = page.older;
    } while (older);
    this.isComplete = true;
  }

  find(query: string): Message[] {
    return this.#version > 0 ? this.#index.find(query) : [];
  }

  /** Everything that has to be loaded to show the message in its own place. */
  backTo(message: Message): Message[] {
    const { includes } = message.isArchived ? archivedMessages : messagesOf(message.chatId);
    return this.#index.backTo(message, includes);
  }

  onMessage = (message: Message): void => {
    if (this.#loading) this.#remember([message]);
  };

  onRemoval = (isRemoved: (message: Message) => boolean): void => {
    this.#index.forget(isRemoved);
    this.#remember([]);
  };

  /** Starts over with the next search, because changes may have been missed. */
  onReconnect = async (): Promise<void> => {
    if (!this.isComplete) return;
    this.#loading = undefined;
    this.#index.clear();
    this.isComplete = false;
  };

  #remember(messages: readonly Message[]): void {
    for (const message of messages) this.#index.remember(message);
    this.checked = this.#index.size;
    this.#version += 1;
  }
}
