import { minute } from '../security/durations.ts';
import { createId } from '../security/tokens.ts';
import { demoFiles, demoPhotos } from './demo-files.ts';
import {
  demoMessages,
  findDemoPartner,
  listDemoContacts,
  listDemoReaders,
  type DemoMessage
} from './demo-messages.ts';
import type {
  Contact,
  ContactList,
  IncomingAttachment,
  IncomingEvent,
  IncomingMessage,
  MessageToSend,
  SignalGateway
} from './gateway.ts';

const demoPrefix = 'demo:';

export function isDemoAccount(accountId: string): boolean {
  return accountId.startsWith(demoPrefix);
}

type Listener = (event: IncomingEvent) => void;

const deliveryDelay = 300;
const reactionDelay = 700;
const replyDelay = 1500;

function toQuote(quoted: DemoMessage, now: number): NonNullable<IncomingMessage['quote']> {
  return { author: quoted.author, text: quoted.text, sentAt: now - quoted.age };
}

/** Stands in for Signal with invented people. Nothing ever leaves this process. */
export class DemoGateway implements SignalGateway {
  readonly #listeners = new Map<string, Listener>();
  readonly #files = new Map<string, Uint8Array>();
  #lastSentAt = 0;

  createAccountId(): string {
    return `${demoPrefix}${createId()}`;
  }

  subscribe(accountId: string, onEvent: Listener): () => Promise<void> {
    this.#listeners.set(accountId, onEvent);
    return async () => void this.#listeners.delete(accountId);
  }

  deliverHistory(accountId: string): void {
    const now = Date.now();
    for (const message of demoMessages) this.deliver(accountId, message, now);
  }

  deliver(accountId: string, demo: DemoMessage, now = Date.now()): void {
    const { chat, author, age, text, quotes, file, expiresIn } = demo;
    const sentAt = now - age;
    const attachments = file ? [this.#storeFile(file)] : [];
    const quote = quotes && { quote: toQuote(quotes, now) };
    const message = { chat, author, sentAt, text, attachments, expiresIn, ...quote };
    this.#emit(accountId, { type: 'message', message });
    this.#deliverAftermath(accountId, demo, sentAt);
  }

  #deliverAftermath(accountId: string, demo: DemoMessage, sentAt: number): void {
    const { chat, author, reactions = [], isDeleted } = demo;
    const chatAddress = chat.address;
    const target = { author: author?.address, sentAt };
    for (const reaction of reactions) {
      const details = { ...reaction, chatAddress, target, isRemoved: false };
      this.#emit(accountId, { type: 'reaction', reaction: details });
    }
    const deletion = { chatAddress, author, sentAt };
    if (!author) this.#confirm(accountId, chat, sentAt, true);
    if (isDeleted) this.#emit(accountId, { type: 'deletion', deletion });
  }

  async send(accountId: string, message: MessageToSend): Promise<number> {
    for (const { content } of message.attachments) {
      for await (const chunk of content) void chunk;
    }
    // Signal also never gives two messages of one sender the same time.
    this.#lastSentAt = Math.max(Date.now(), this.#lastSentAt + 1);
    this.#scheduleAnswer(accountId, message, this.#lastSentAt);
    return this.#lastSentAt;
  }

  async react(): Promise<void> {}

  async deleteForEveryone(): Promise<void> {}

  async confirmRead(): Promise<void> {}

  async acceptIdentity(): Promise<void> {}

  async deleteLeftovers(): Promise<void> {}

  async listContacts(): Promise<ContactList> {
    return { contacts: listDemoContacts(), isComplete: true };
  }

  async readPhoto(_: string, address: string): Promise<Uint8Array | undefined> {
    return demoPhotos[address]?.();
  }

  async *readAttachment(id: string): AsyncGenerator<Uint8Array> {
    const file = this.#files.get(id);
    if (!file) throw new Error('Unknown demo attachment');
    yield file;
  }

  async deleteAttachment(id: string): Promise<void> {
    this.#files.delete(id);
  }

  #emit(accountId: string, event: IncomingEvent): void {
    this.#listeners.get(accountId)?.(event);
  }

  /** In a group, the last person has received the message, but never reads it. */
  #confirm(accountId: string, chat: Contact, sentAt: number, areReading: boolean): void {
    const readers = listDemoReaders(chat);
    for (const [index, person] of readers.entries()) {
      const isRead = areReading && (index === 0 || index < readers.length - 1);
      const at = Math.min(sentAt + minute, Date.now());
      const receipt = { person, isRead, at, sentAts: [sentAt], chatAddresses: [chat.address] };
      this.#emit(accountId, { type: 'receipt', receipt });
    }
  }

  #scheduleAnswer(accountId: string, { chatAddress, text }: MessageToSend, sentAt: number): void {
    const { chat, author, expiresIn } = findDemoPartner(chatAddress);
    const target = { author: undefined, sentAt };
    const reaction = { chatAddress, author, target, emoji: '👍', isRemoved: false };
    const react = () => this.#emit(accountId, { type: 'reaction', reaction });
    const answer = () => {
      this.#confirm(accountId, chat, sentAt, true);
      const quote = { ...target, text };
      const reply = { chat, author, text: 'Thanks! This is an automatic demo reply.', quote };
      const message = { ...reply, sentAt: Date.now(), attachments: [], expiresIn };
      this.#emit(accountId, { type: 'message', message });
    };
    // unref: a pending answer must not keep the process alive.
    setTimeout(() => this.#confirm(accountId, chat, sentAt, false), deliveryDelay).unref();
    setTimeout(react, reactionDelay).unref();
    setTimeout(answer, replyDelay).unref();
  }

  #storeFile(name: keyof typeof demoFiles): IncomingAttachment {
    const { contentType, create } = demoFiles[name];
    const id = createId();
    const content = create();
    this.#files.set(id, content);
    return { id, name, contentType, size: content.length };
  }
}
