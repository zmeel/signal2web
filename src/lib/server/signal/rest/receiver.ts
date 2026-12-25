import { WebSocket } from 'ws';
import { hour, minute, second } from '../../security/durations.ts';

export interface ReceiverOptions {
  /** Looked up again for every connection, because it can change. */
  readonly findUrl: () => Promise<URL>;
  readonly onData: (data: string) => void;
}

const firstRetry = second;
const longestRetry = minute;
/** The service answers when a connection is closed, unless it is gone altogether. */
const closingTime = 2 * second;
/**
 * After a restart of signal-cli, the service keeps connections open that no longer
 * receive anything. When it has been quiet for this long, a new one is made to be sure.
 */
const longestSilence = hour;

/**
 * Keeps a connection open on which the service reports new messages of one account.
 * The WebSocket that Node.js has built in is not used, because it drops messages that
 * arrive while the connection is being closed.
 */
export class Receiver {
  readonly #options: ReceiverOptions;
  #socket: WebSocket | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #retryDelay = firstRetry;
  #isStopped = false;

  constructor(options: ReceiverOptions) {
    this.#options = options;
    void this.#open();
  }

  /** Messages that were already on their way are still passed on. */
  async stop(): Promise<void> {
    this.#isStopped = true;
    clearTimeout(this.#timer);
    const socket = this.#socket;
    if (!socket || socket.readyState === WebSocket.CLOSED) return;
    await new Promise<void>((resolve) => {
      socket.on('close', () => resolve());
      setTimeout(resolve, closingTime).unref();
      socket.close();
    });
  }

  async #open(): Promise<void> {
    try {
      const url = await this.#options.findUrl();
      if (this.#isStopped) return;
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      this.#listen(new WebSocket(url));
    } catch {
      this.#retryLater();
    }
  }

  #listen(socket: WebSocket): void {
    this.#socket = socket;
    socket.on('open', () => {
      this.#retryDelay = firstRetry;
      this.#watchSilence(socket);
    });
    socket.on('message', (data) => {
      this.#watchSilence(socket);
      this.#options.onData(data.toString());
    });
    // Every error is followed by "close", which is where trying again starts.
    socket.on('error', () => undefined);
    socket.on('close', () => this.#retryLater());
  }

  #watchSilence(socket: WebSocket): void {
    this.#plan(() => socket.close(), longestSilence);
  }

  #retryLater(): void {
    this.#plan(() => void this.#open(), this.#retryDelay);
    this.#retryDelay = Math.min(this.#retryDelay * 2, longestRetry);
  }

  #plan(action: () => void, delay: number): void {
    clearTimeout(this.#timer);
    if (this.#isStopped) return;
    this.#timer = setTimeout(action, delay);
    this.#timer.unref();
  }
}
