import { createId } from '../security/tokens.ts';
import { demoMessages, type DemoMessage } from './demo-messages.ts';
import type { IncomingAttachment, IncomingMessage, SignalGateway } from './gateway.ts';

type Listener = (message: IncomingMessage) => void;

/** Stands in for Signal with invented people. Nothing ever leaves this process. */
export class DemoGateway implements SignalGateway {
  readonly #listeners = new Map<string, Listener>();
  readonly #files = new Map<string, Uint8Array>();

  createNumber(): string {
    return `demo:${createId()}`;
  }

  subscribe(number: string, onMessage: Listener): () => void {
    this.#listeners.set(number, onMessage);
    return () => void this.#listeners.delete(number);
  }

  deliverHistory(number: string): void {
    for (const message of demoMessages) this.deliver(number, message);
  }

  deliver(number: string, { file, age, ...message }: DemoMessage): void {
    const attachments = file ? [this.#storeFile(file)] : [];
    this.#listeners.get(number)?.({ ...message, sentAt: Date.now() - age, attachments });
  }

  async *readAttachment(id: string): AsyncGenerator<Uint8Array> {
    const file = this.#files.get(id);
    if (!file) throw new Error('Unknown demo attachment');
    yield file;
  }

  async deleteAttachment(id: string): Promise<void> {
    this.#files.delete(id);
  }

  #storeFile({ name, text }: { name: string; text: string }): IncomingAttachment {
    const id = createId();
    const content = new TextEncoder().encode(text);
    this.#files.set(id, content);
    return { id, name, contentType: 'text/plain', size: content.length };
  }
}
