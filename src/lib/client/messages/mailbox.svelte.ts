import type { LiveMessage, MessagePage, SealedChat } from '#lib/shared/messages.ts';
import { callApi } from '../api.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { openChat, openMessage, type Chat, type Message } from './open-sealed.ts';

/** The opened chats of the current user. Exists only while the page is unlocked. */
export class Mailbox {
  chats = $state.raw<readonly Chat[]>([]);
  selectedId = $state<string>();
  /** Messages of the selected chat, oldest first. */
  messages = $state.raw<readonly Message[]>([]);
  older = $state<string | null>(null);
  readonly selected = $derived(this.chats.find(({ chatId }) => chatId === this.selectedId));

  readonly #keyPair: KeyPair;

  constructor(keyPair: KeyPair) {
    this.#keyPair = keyPair;
  }

  async loadChats(): Promise<void> {
    const { chats } = await callApi<{ chats: SealedChat[] }>('GET', '/api/chats');
    this.chats = await Promise.all(chats.map((chat) => openChat(chat, this.#keyPair)));
  }

  clear(): void {
    this.chats = [];
    this.selectedId = undefined;
    this.messages = [];
    this.older = null;
  }

  async select(chatId: string): Promise<void> {
    this.selectedId = chatId;
    this.messages = [];
    this.older = null;
    await this.#loadPage(chatId, '');
  }

  async loadOlder(): Promise<void> {
    if (this.selectedId && this.older) {
      await this.#loadPage(this.selectedId, `?before=${this.older}`);
    }
  }

  async #loadPage(chatId: string, query: string): Promise<void> {
    const page = await callApi<MessagePage>('GET', `/api/chats/${chatId}/messages${query}`);
    const opened = await Promise.all(page.messages.map((one) => openMessage(one, this.#keyPair)));
    // The user may have opened another chat while this one was loading.
    if (this.selectedId !== chatId) return;
    this.#add(opened);
    this.older = page.older;
  }

  /** Listens for new messages. Returns a function that stops it. */
  listen(): () => void {
    const events = new EventSource('/api/events');
    // Also runs after an interruption, to pick up what arrived in the meantime.
    events.onopen = () => void this.#refresh().catch(() => undefined);
    events.onmessage = ({ data }: MessageEvent<string>) =>
      void this.#receive(JSON.parse(data) as LiveMessage).catch(() => undefined);
    return () => events.close();
  }

  async #refresh(): Promise<void> {
    await this.loadChats();
    if (this.selectedId) await this.#loadPage(this.selectedId, '');
  }

  async #receive(update: LiveMessage): Promise<void> {
    const chat = await openChat(update.chat, this.#keyPair);
    const others = this.chats.filter(({ chatId }) => chatId !== chat.chatId);
    this.chats = [chat, ...others].toSorted((a, b) => b.lastMessageAt - a.lastMessageAt);
    if (chat.chatId !== this.selectedId) return;
    this.#add([await openMessage(update.message, this.#keyPair)]);
  }

  /** The same message can arrive twice: live, and as part of a page. */
  #add(added: readonly Message[]): void {
    const isAdded = (id: string) => added.some(({ messageId }) => messageId === id);
    const others = this.messages.filter(({ messageId }) => !isAdded(messageId));
    this.messages = [...others, ...added].toSorted((a, b) => a.sentAt - b.sentAt);
  }
}
