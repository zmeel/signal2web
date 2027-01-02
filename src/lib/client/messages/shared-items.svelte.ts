import { messagesOf } from './conversation.svelte.ts';
import type { Mailbox, MailboxListener } from './mailbox.svelte.ts';
import type { Message } from './open-sealed.ts';
import { SharedIndex, type Shared, type SharedList } from './shared-index.ts';

/**
 * Everything that was shared in a chat, newest first. The server cannot tell which messages
 * contain a link, so the browser opens all messages of the chat, and shows what it finds.
 */
export class SharedItems implements MailboxListener, SharedList {
  isComplete = $state(false);
  /** How many messages have been opened so far. */
  checked = $state(0);
  #all = $state.raw<readonly Shared[]>([]);
  readonly media = $derived(this.#all.flatMap(({ media }) => media));
  readonly files = $derived(this.#all.flatMap(({ files }) => files));
  readonly links = $derived(this.#all.flatMap(({ links }) => links));

  readonly #mailbox: Mailbox;
  readonly #chatId: string;
  readonly #index = new SharedIndex();
  #round = 0;

  constructor(mailbox: Mailbox, chatId: string) {
    this.#mailbox = mailbox;
    this.#chatId = chatId;
  }

  /** Can be repeated. What is on the screen stays there in the meantime. */
  async load(): Promise<void> {
    this.#round += 1;
    const round = this.#round;
    this.#index.startRound();
    let position: string | null = null;
    do {
      const page = await this.#mailbox.loadPage(`/api/messages?chat=${this.#chatId}`, position);
      // Meanwhile, loading may have started again.
      if (this.#round !== round) return;
      this.#remember(page.messages);
      position = page.next;
    } while (position);
    this.#index.finishRound();
    this.#remember([]);
    this.isComplete = true;
  }

  onMessage = (message: Message): void => {
    if (messagesOf(this.#chatId).includes(message)) this.#remember([message]);
    // Such as a message that has just been archived.
    else this.onRemoval(({ messageId }) => messageId === message.messageId);
  };

  onRemoval = (isRemoved: (message: Message) => boolean): void => {
    this.#index.forget(isRemoved);
    this.#remember([]);
  };

  onReconnect = (): Promise<void> => this.load();

  #remember(messages: readonly Message[]): void {
    this.#index.remember(messages);
    this.checked = this.#index.checked;
    this.#all = this.#index.list();
  }
}
