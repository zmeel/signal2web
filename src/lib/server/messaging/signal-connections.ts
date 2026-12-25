import type { AppContext } from '../app-context.ts';
import { describeError, log } from '../logger.ts';
import { inTransaction } from '../storage/database.ts';
import type { IncomingEvent } from '../signal/gateway.ts';
import { receiveReaction } from './react.ts';
import { receiveMessage } from './receive-message.ts';
import {
  deleteSignalAccount,
  insertSignalAccount,
  listSignalAccounts,
  type SignalAccount
} from './signal-accounts.ts';

interface Connection {
  readonly stop: () => void;
  /** Work in progress. Each message waits for the one before, which keeps them in order. */
  queue: Promise<void>;
}

/** Keeps one receiving connection open for every linked Signal account. */
export class SignalConnections {
  readonly #context: AppContext;
  readonly #connections = new Map<string, Connection>();

  constructor(context: AppContext) {
    this.#context = context;
  }

  start(): void {
    const { database, masterKey } = this.#context;
    for (const account of listSignalAccounts(database, masterKey)) this.#connect(account);
  }

  link(account: SignalAccount): void {
    const { database, masterKey } = this.#context;
    insertSignalAccount(database, masterKey, account);
    this.#connect(account);
  }

  /** Permanently removes the link and everything that was stored through it. */
  async unlink(userId: string): Promise<void> {
    const connection = this.#connections.get(userId);
    this.#connections.delete(userId);
    connection?.stop();
    // A message still being stored would otherwise appear after the cleanup.
    await connection?.queue;
    const { database, attachmentFiles } = this.#context;
    inTransaction(database, () => deleteSignalAccount(database, userId));
    await attachmentFiles.deleteAll(userId);
  }

  #connect({ userId, number }: SignalAccount): void {
    const receive = (event: IncomingEvent) => {
      connection.queue = connection.queue.then(() => this.#receive(userId, event));
    };
    // One can remain after a reset from the command line, which runs outside this process.
    this.#connections.get(userId)?.stop();
    const stop = this.#context.signal.subscribe(number, receive);
    const connection: Connection = { stop, queue: Promise.resolve() };
    this.#connections.set(userId, connection);
  }

  /** One bad message must not stop the ones behind it. */
  async #receive(userId: string, event: IncomingEvent): Promise<void> {
    try {
      if (event.type === 'message') await receiveMessage(this.#context, userId, event.message);
      else receiveReaction(this.#context, userId, event.reaction);
    } catch (error) {
      log('message_failed', describeError(error));
    }
  }
}
