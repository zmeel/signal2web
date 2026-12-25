import type { Mailbox, MailboxListener } from './mailbox.svelte.ts';
import type { Message } from './open-sealed.ts';

/** How far to look back for a quoted message before giving up: about 1000 messages. */
const maximumLookback = 20;

/** The messages of one opened chat, oldest first. */
export class Conversation implements MailboxListener {
  messages = $state.raw<readonly Message[]>([]);
  older = $state<string | null>(null);
  isLoaded = $state(false);

  readonly #mailbox: Mailbox;
  readonly #chatId: string;
  readonly #path: string;

  constructor(mailbox: Mailbox, chatId: string) {
    this.#mailbox = mailbox;
    this.#chatId = chatId;
    this.#path = `/api/chats/${chatId}/messages`;
  }

  async loadNewest(): Promise<void> {
    const { messages, older } = await this.#mailbox.loadPage(this.#path, null);
    // After an interruption, only a page that connects to the known messages leaves no gap.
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
    const { messages, older } = await this.#mailbox.loadPage(this.#path, this.older);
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
    if (message.chatId !== this.#chatId) return;
    const [oldest] = this.messages;
    // A reaction to an older message that is not shown yet; it comes with its own page.
    if (this.older && oldest && message.sentAt < oldest.sentAt) return;
    this.#add([message]);
  };

  onReconnect = (): Promise<void> => this.loadNewest();

  /** The same message can arrive twice: live, and as part of a page. */
  #add(added: readonly Message[]): void {
    const isAdded = (id: string) => added.some(({ messageId }) => messageId === id);
    const others = this.messages.filter(({ messageId }) => !isAdded(messageId));
    this.messages = [...others, ...added].toSorted((a, b) => a.sentAt - b.sentAt);
  }
}
