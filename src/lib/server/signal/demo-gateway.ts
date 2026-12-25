import { createId } from '../security/tokens.ts';
import { demoFiles } from './demo-files.ts';
import { demoMessages, findDemoPartner, type DemoMessage } from './demo-messages.ts';
import type {
  IncomingAttachment,
  IncomingEvent,
  IncomingMessage,
  MessageToSend,
  SignalGateway
} from './gateway.ts';

type Listener = (event: IncomingEvent) => void;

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

  createNumber(): string {
    return `demo:${createId()}`;
  }

  subscribe(number: string, onEvent: Listener): () => void {
    this.#listeners.set(number, onEvent);
    return () => void this.#listeners.delete(number);
  }

  deliverHistory(number: string): void {
    const now = Date.now();
    for (const message of demoMessages) this.deliver(number, message, now);
  }

  deliver(number: string, demo: DemoMessage, now = Date.now()): void {
    const { chat, author, age, text, quotes, file, expiresIn } = demo;
    const sentAt = now - age;
    const attachments = file ? [this.#storeFile(file)] : [];
    const quote = quotes && { quote: toQuote(quotes, now) };
    const message = { chat, author, sentAt, text, attachments, expiresIn, ...quote };
    this.#emit(number, { type: 'message', message });
    this.#deliverAftermath(number, demo, sentAt);
  }

  #deliverAftermath(number: string, demo: DemoMessage, sentAt: number): void {
    const { chat, author, reactions = [], isDeleted } = demo;
    const chatAddress = chat.address;
    const target = { author: author?.address, sentAt };
    for (const reaction of reactions) {
      const details = { ...reaction, chatAddress, target, isRemoved: false };
      this.#emit(number, { type: 'reaction', reaction: details });
    }
    const deletion = { chatAddress, author, sentAt };
    if (isDeleted) this.#emit(number, { type: 'deletion', deletion });
  }

  async send(number: string, message: MessageToSend): Promise<number> {
    for (const { content } of message.attachments) {
      for await (const chunk of content) void chunk;
    }
    // Signal also never gives two messages of one sender the same time.
    this.#lastSentAt = Math.max(Date.now(), this.#lastSentAt + 1);
    this.#scheduleAnswer(number, message, this.#lastSentAt);
    return this.#lastSentAt;
  }

  async react(): Promise<void> {}

  async deleteForEveryone(): Promise<void> {}

  async *readAttachment(id: string): AsyncGenerator<Uint8Array> {
    const file = this.#files.get(id);
    if (!file) throw new Error('Unknown demo attachment');
    yield file;
  }

  async deleteAttachment(id: string): Promise<void> {
    this.#files.delete(id);
  }

  #emit(number: string, event: IncomingEvent): void {
    this.#listeners.get(number)?.(event);
  }

  #scheduleAnswer(number: string, { chatAddress, text }: MessageToSend, sentAt: number): void {
    const { chat, author, expiresIn } = findDemoPartner(chatAddress);
    const target = { author: undefined, sentAt };
    const reaction = { chatAddress, author, target, emoji: '👍', isRemoved: false };
    const react = () => this.#emit(number, { type: 'reaction', reaction });
    const answer = () => {
      const quote = { ...target, text };
      const reply = { chat, author, text: 'Thanks! This is an automatic demo reply.', quote };
      const message = { ...reply, sentAt: Date.now(), attachments: [], expiresIn };
      this.#emit(number, { type: 'message', message });
    };
    // unref: a pending answer must not keep the process alive.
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
