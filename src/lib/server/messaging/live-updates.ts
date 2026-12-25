import type { LiveMessage } from '../../shared/messages.ts';

const maximumPerUser = 20;

interface Subscriber {
  readonly send: (update: LiveMessage) => void;
  readonly close: () => void;
}

/**
 * Passes new messages to open pages. The user ID always comes from the session of
 * the listening page, so there is no input with which to ask for someone else's.
 */
export class LiveUpdates {
  readonly #subscribers = new Map<string, Set<Subscriber>>();

  subscribe(userId: string, subscriber: Subscriber): () => void {
    const own = this.#subscribers.get(userId) ?? new Set();
    this.#subscribers.set(userId, own.add(subscriber));
    const [oldest] = own;
    if (own.size > maximumPerUser) oldest?.close();
    return () => {
      own.delete(subscriber);
      if (own.size === 0 && this.#subscribers.get(userId) === own) {
        this.#subscribers.delete(userId);
      }
    };
  }

  publish(userId: string, update: LiveMessage): void {
    for (const { send } of this.#subscribers.get(userId) ?? []) send(update);
  }
}
