import type { LiveUpdate, MessagePage, ReceiptContent, SealedChat } from '#lib/shared/messages.ts';
import { ApiError, callApi } from '../api.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { compareChats } from './organise.ts';
import { openChat, openMessage, type Chat, type Message } from './open-sealed.ts';
import { fetchReceipts } from './receipts.ts';

const retryDelay = 5000;

export interface OpenedPage {
  readonly messages: readonly Message[];
  readonly next: string | null;
}

/** Older messages come before a position, and newer ones after it. */
export type Direction = 'before' | 'after';

export function positionOf({ sentAt, messageId }: Message): string {
  return `${sentAt}.${messageId}`;
}

export interface MailboxListener {
  /** A message is new, or something about it changed. */
  readonly onMessage?: (message: Message) => void;
  /** Messages were deleted. The function tells whether a given one is among them. */
  readonly onRemoval?: (isRemoved: (message: Message) => boolean) => void;
  /** Updates may have been missed. */
  readonly onReconnect?: () => Promise<void>;
}

/** The opened chats of the current user. Exists only while the page is unlocked. */
export class Mailbox {
  /** Pinned chats first, and then the most recent activity. */
  chats = $state.raw<readonly Chat[]>([]);
  isLoaded = $state(false);
  isConnected = $state(true);
  readonly active = $derived(this.chats.filter(({ isArchived }) => !isArchived));
  readonly archived = $derived(this.chats.filter(({ isArchived }) => isArchived));
  readonly unread = $derived(this.chats.reduce((total, chat) => total + chat.unread, 0));
  /** Unfinished messages by chat. They stay in memory, because they are private too. */
  readonly drafts: Record<string, string> = {};

  readonly #keyPair: KeyPair;
  readonly #onSessionEnd: () => void;
  #listeners: readonly MailboxListener[] = [];
  #events: EventSource | undefined;
  #queue: Promise<void> = Promise.resolve();
  #retry: ReturnType<typeof setTimeout> | undefined;

  constructor(keyPair: KeyPair, onSessionEnd: () => void) {
    this.#keyPair = keyPair;
    this.#onSessionEnd = onSessionEnd;
  }

  async loadChats(): Promise<void> {
    const { chats } = await callApi<{ chats: SealedChat[] }>('GET', '/api/chats');
    this.chats = await Promise.all(chats.map((chat) => openChat(chat, this.#keyPair)));
    this.isLoaded = true;
  }

  /** Without a position, this gives the newest messages. */
  async loadPage(
    path: string,
    position: string | null,
    direction: Direction = 'before'
  ): Promise<OpenedPage> {
    const query = position ? `${path.includes('?') ? '&' : '?'}${direction}=${position}` : '';
    const { messages, next } = await callApi<MessagePage>('GET', `${path}${query}`);
    const opened = await Promise.all(messages.map((one) => openMessage(one, this.#keyPair)));
    return { messages: opened, next };
  }

  /** Who received and read a message of the user. */
  loadReceipts(messageId: string): Promise<ReceiptContent[]> {
    return fetchReceipts(messageId, this.#keyPair);
  }

  find(chatId: string | undefined): Chat | undefined {
    return this.chats.find((chat) => chat.chatId === chatId);
  }

  /** Returns a function that stops listening. */
  addListener(listener: MailboxListener): () => void {
    this.#listeners = [...this.#listeners, listener];
    return () => {
      this.#listeners = this.#listeners.filter((one) => one !== listener);
    };
  }

  /** Keeps a connection for live updates open. Returns a function that ends it. */
  connect(): () => void {
    this.#open();
    return () => {
      this.#events?.close();
      clearTimeout(this.#retry);
    };
  }

  #open(): void {
    const events = new EventSource('/api/events');
    this.#events = events;
    events.onopen = () => void this.#catchUp();
    events.onmessage = ({ data }: MessageEvent<string>) =>
      this.#enqueue(JSON.parse(data) as LiveUpdate);
    events.onerror = () => {
      this.isConnected = false;
      // After a lost connection the browser tries again itself, but not after a refusal.
      if (events.readyState !== EventSource.CLOSED) return;
      this.#retry = setTimeout(() => this.#open(), retryDelay);
      void this.#catchUp();
    };
  }

  /** Fetches what may have been missed. Also notices when the session has ended. */
  async #catchUp(): Promise<void> {
    try {
      await this.loadChats();
      await Promise.all(this.#listeners.map((listener) => listener.onReconnect?.()));
      this.isConnected = this.#events?.readyState === EventSource.OPEN;
    } catch (error) {
      this.isConnected = false;
      if (error instanceof ApiError && error.code === 'sign_in_required') this.#onSessionEnd();
    }
  }

  /** Opening one update can take longer than the next, so they wait for each other. */
  #enqueue(update: LiveUpdate): void {
    this.#queue = this.#queue.then(() => this.#receive(update)).catch(() => undefined);
  }

  async #receive({ chats, messages, ...removed }: LiveUpdate): Promise<void> {
    const changed = await Promise.all(chats.map((chat) => openChat(chat, this.#keyPair)));
    const opened = await Promise.all(messages.map((one) => openMessage(one, this.#keyPair)));
    const isOutdated = ({ chatId }: Chat) =>
      removed.removedChats.includes(chatId) || changed.some((chat) => chat.chatId === chatId);
    const others = this.chats.filter((chat) => !isOutdated(chat));
    this.chats = [...changed, ...others].toSorted(compareChats);
    this.#announceRemoval(removed);
    for (const message of opened) {
      for (const { onMessage } of this.#listeners) onMessage?.(message);
    }
  }

  #announceRemoval({
    removedChats,
    removedMessages
  }: Pick<LiveUpdate, 'removedChats' | 'removedMessages'>): void {
    if (removedChats.length + removedMessages.length === 0) return;
    const isRemoved = ({ chatId, messageId }: Message) =>
      removedChats.includes(chatId) || removedMessages.includes(messageId);
    for (const { onRemoval } of this.#listeners) onRemoval?.(isRemoved);
  }
}
