import type { AppContext } from '../app-context.ts';
import { describeError, log } from '../logger.ts';
import { inTransaction } from '../storage/database.ts';
import { isDemoAccount } from '../signal/demo-gateway.ts';
import type { IncomingEvent } from '../signal/gateway.ts';
import { receiveTimer } from './disappearing.ts';
import { receiveNewIdentity } from './identity.ts';
import { receiveReaction } from './react.ts';
import { receiveRead } from './read.ts';
import { receiveEdit } from './receive-edit.ts';
import { receiveMessage } from './receive-message.ts';
import { receiveReceipt } from './receive-receipt.ts';
import { receiveDeletion } from './remote-deletion.ts';
import { receiveNames } from './save-chat.ts';
import {
  deleteSignalAccount,
  findSignalAccount,
  insertSignalAccount,
  listSignalAccounts,
  type SignalAccount
} from './signal-accounts.ts';

interface Connection {
  readonly accountId: string;
  readonly stop: () => Promise<void>;
  /** Work in progress. Each message waits for the one before, which keeps them in order. */
  queue: Promise<void>;
}

async function handleEvent(context: AppContext, userId: string, event: IncomingEvent) {
  switch (event.type) {
    case 'message':
      return receiveMessage(context, userId, event.message);
    case 'edit':
      return receiveEdit(context, userId, event.edit);
    case 'reaction':
      return receiveReaction(context, userId, event.reaction);
    case 'deletion':
      return receiveDeletion(context, userId, event.deletion);
    case 'timer':
      return receiveTimer(context, userId, event.timer);
    default:
      return handleNews(context, userId, event);
  }
}

/** What is not part of a conversation itself. */
function handleNews(
  context: AppContext,
  userId: string,
  event: Extract<IncomingEvent, { type: 'read' | 'receipt' | 'identity' | 'names' }>
) {
  switch (event.type) {
    case 'read':
      return receiveRead(context, userId, event.read);
    case 'receipt':
      return receiveReceipt(context, userId, event.receipt);
    case 'identity':
      return receiveNewIdentity(context, userId, event.person);
    case 'names':
      return receiveNames(context, userId, event.contacts);
  }
}

/** Keeps one receiving connection open for every linked Signal account. */
export class SignalConnections {
  readonly #context: AppContext;
  readonly #connections = new Map<string, Connection>();

  constructor(context: AppContext) {
    this.#context = context;
  }

  start(): void {
    const { database, masterKey, demo } = this.#context;
    for (const account of listSignalAccounts(database, masterKey)) {
      // Demo accounts can remain from before the server was connected to Signal.
      if (isDemoAccount(account.accountId) === Boolean(demo)) void this.connect(account);
    }
  }

  /** Stops receiving, and finishes what has already arrived. */
  async stop(): Promise<void> {
    await Promise.all([...this.#connections.keys()].map((userId) => this.#disconnect(userId)));
  }

  async link(account: SignalAccount): Promise<void> {
    const { database, masterKey } = this.#context;
    insertSignalAccount(database, masterKey, account);
    await this.connect(account);
  }

  /** Permanently removes the link and everything that was stored through it. */
  async unlink(userId: string): Promise<void> {
    const { database, masterKey, attachmentFiles } = this.#context;
    // When the user has just been removed, only the connection still knows the account.
    const { accountId } = this.#connections.get(userId) ??
      findSignalAccount(database, masterKey, userId) ?? { accountId: undefined };
    // A message still being stored would otherwise appear after the cleanup.
    await this.#disconnect(userId);
    inTransaction(database, () => deleteSignalAccount(database, userId));
    await attachmentFiles.deleteAll(userId);
    if (accountId) await this.#removeFromService(accountId);
  }

  /** Starts receiving. An existing connection is replaced. */
  async connect({ userId, accountId }: SignalAccount): Promise<void> {
    if (this.#connections.has(userId)) await this.#disconnect(userId);
    const receive = (event: IncomingEvent) => {
      connection.queue = connection.queue.then(() => this.#receive(userId, event));
    };
    const stop = this.#context.signal.subscribe(accountId, receive);
    const connection: Connection = { accountId, stop, queue: Promise.resolve() };
    this.#connections.set(userId, connection);
  }

  async #disconnect(userId: string): Promise<void> {
    const connection = this.#connections.get(userId);
    this.#connections.delete(userId);
    await connection?.stop();
    await connection?.queue;
  }

  /** If this fails, the next cleanup of unknown accounts removes it after all. */
  async #removeFromService(accountId: string): Promise<void> {
    if (isDemoAccount(accountId)) return;
    try {
      await this.#context.devices?.removeAccount(accountId);
    } catch (error) {
      log('signal_unavailable', describeError(error));
    }
  }

  /** One bad message must not stop the ones behind it. */
  async #receive(userId: string, event: IncomingEvent): Promise<void> {
    try {
      await handleEvent(this.#context, userId, event);
    } catch (error) {
      log('message_failed', describeError(error));
    }
  }
}
