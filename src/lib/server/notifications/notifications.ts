import type { AppContext } from '../app-context.ts';
import { describeError, log } from '../logger.ts';
import { isUnread } from '../messaging/messages.ts';
import { RequestError } from '../request-error.ts';
import type { SendPush } from './send-push.ts';
import { deleteSubscription, listSubscriptions, type Subscription } from './subscriptions.ts';

/** Long enough for an open page to show the message, and to say that it was read. */
const defaultDelay = 4000;

type Storage = Pick<AppContext, 'database' | 'masterKey'>;

/** Tells the browsers of a user that there is something new, and nothing more. */
export class Notifications {
  readonly #storage: Storage;
  readonly #send: SendPush;
  readonly #delay: number;
  /** New messages of each user that are waiting for the delay to pass. */
  readonly #waiting = new Map<string, string[]>();

  constructor(storage: Storage, send: SendPush, delay = defaultDelay) {
    this.#storage = storage;
    this.#send = send;
    this.#delay = delay;
  }

  /** Several messages shortly after each other lead to one notification. */
  announce(userId: string, messageId: string): void {
    const waiting = this.#waiting.get(userId);
    if (waiting) return void waiting.push(messageId);
    this.#waiting.set(userId, [messageId]);
    setTimeout(() => void this.#notify(userId), this.#delay).unref();
  }

  /** Unlike other notifications, this one reports whether the push service accepted it. */
  async sendTest(userId: string, sessionId: string): Promise<void> {
    const { database, masterKey } = this.#storage;
    const subscriptions = listSubscriptions(database, masterKey, userId);
    const own = subscriptions.find((subscription) => subscription.sessionId === sessionId);
    if (!own || !(await this.#notifyOne(own))) throw new RequestError('push_refused');
  }

  async #notify(userId: string): Promise<void> {
    const messages = this.#waiting.get(userId) ?? [];
    this.#waiting.delete(userId);
    const { database, masterKey } = this.#storage;
    try {
      if (!messages.some((id) => isUnread(database, userId, id))) return;
      const subscriptions = listSubscriptions(database, masterKey, userId);
      await Promise.all(subscriptions.map((subscription) => this.#notifyOne(subscription)));
    } catch (error) {
      log('notification_failed', describeError(error));
    }
  }

  /** Returns whether it was sent. */
  async #notifyOne({ sessionId, endpoint }: Subscription): Promise<boolean> {
    try {
      const result = await this.#send(endpoint);
      if (result === 'gone') deleteSubscription(this.#storage.database, sessionId);
      return result === 'sent';
    } catch (error) {
      log('notification_failed', describeError(error));
      return false;
    }
  }
}
