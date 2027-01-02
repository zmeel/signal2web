import type { AttachmentContent } from '#lib/shared/messages.ts';
import type { WhatsAppMessage } from '#lib/shared/whatsapp.ts';
import type { MessageList } from '../messages/conversation.svelte.ts';
import { MessageIndex } from '../messages/message-index.ts';
import type { Chat, Message } from '../messages/open-sealed.ts';
import { SharedIndex, type SharedList } from '../messages/shared-index.ts';
import type { StoredChat } from './stored-chat.ts';

const pageSize = 50;

/** As if it were a chat of Signal, so that the same parts of the page can show it. */
export function asChat(chat: StoredChat): Chat {
  const { chatId, title, people, ownName, until: lastMessageAt } = chat;
  const isGroup = people.filter((name) => name !== ownName).length > 1;
  const state = { unread: 0, isArchived: false, isPinned: false, latest: undefined };
  const timer = { expiresIn: null, hasNewIdentity: false };
  const kind = isGroup ? 'group' : 'direct';
  return { chatId, address: title, title, kind, lastMessageAt, ...state, ...timer };
}

function remarkOf({ author, isRemark }: WhatsAppMessage): Pick<Message, 'remark'> {
  if (!author) return { remark: 'chat' };
  return isRemark ? { remark: 'message' } : {};
}

function asMessage(message: WhatsAppMessage, index: number, chat: StoredChat): Message {
  const { author, text, sentAt, attachment, isEdited = false } = message;
  const attachments: AttachmentContent[] = attachment ? [attachment] : [];
  const isOther = author !== undefined && author !== chat.ownName;
  return {
    chatId: chat.chatId,
    // In the order of the chat, also for messages from the same second.
    messageId: String(index).padStart(8, '0'),
    ...(isOther && { author: { address: author, name: author } }),
    text,
    attachments,
    sentAt,
    isEdited,
    isArchived: false,
    expiresIn: null,
    reactions: [],
    receipts: null,
    ...remarkOf(message)
  };
}

function findShared(messages: readonly Message[]): SharedList {
  const index = new SharedIndex();
  index.remember(messages);
  const all = index.list();
  return {
    media: all.flatMap(({ media }) => media),
    files: all.flatMap(({ files }) => files),
    links: all.flatMap(({ links }) => links),
    isComplete: true,
    checked: messages.length
  };
}

/** All messages of a chat from WhatsApp, of which the page shows only a part. */
export class StoredConversation implements MessageList {
  readonly #all: readonly Message[];
  readonly #index = new MessageIndex();
  #shared: SharedList | undefined;
  #start = $state(0);
  #end = $state(0);
  readonly messages = $derived.by(() => this.#all.slice(this.#start, this.#end));

  constructor(chat: StoredChat, messages: readonly WhatsAppMessage[]) {
    this.#all = messages.map((message, index) => asMessage(message, index, chat));
    for (const message of this.#all) this.#index.remember(message);
    this.showNewest();
  }

  /** Looked up only when somebody asks for it, and then remembered. */
  get shared(): SharedList {
    return (this.#shared ??= findShared(this.#all));
  }

  get older(): string | null {
    return this.#start > 0 ? String(this.#start) : null;
  }

  get newer(): string | null {
    return this.#end < this.#all.length ? String(this.#end) : null;
  }

  showNewest(): void {
    this.#end = this.#all.length;
    this.#start = Math.max(0, this.#end - pageSize);
  }

  /** Shows a message with what came before and after it. */
  showAround({ messageId }: Message): void {
    const place = Number(messageId);
    this.#start = Math.max(0, place - pageSize);
    this.#end = Math.min(this.#all.length, place + pageSize);
  }

  async loadOlder(): Promise<void> {
    this.#start = Math.max(0, this.#start - pageSize);
  }

  async loadNewer(): Promise<() => void> {
    return () => (this.#end = Math.min(this.#all.length, this.#end + pageSize));
  }

  find(messageId: string): Message | undefined {
    return this.messages.find((message) => message.messageId === messageId);
  }

  async reach(messageId: string): Promise<boolean> {
    this.#start = Math.min(this.#start, Number(messageId));
    return this.find(messageId) !== undefined;
  }

  /** Everything that was found, newest first. */
  search(query: string): Message[] {
    return this.#index.find(query, Infinity);
  }
}
