import { hour } from '../security/durations.ts';

const maximumAttempts = 5;

/**
 * Only one person at a time can link. Without a limit, a user who starts again and
 * again without finishing would keep everyone else from linking.
 */
export class LinkingLimit {
  /** When each user started an attempt that has not led to a link. */
  readonly #attempts = new Map<string, number[]>();

  isReached(userId: string): boolean {
    const recent = (this.#attempts.get(userId) ?? []).filter((at) => at > Date.now() - hour);
    this.#attempts.set(userId, recent);
    return recent.length >= maximumAttempts;
  }

  count(userId: string): void {
    this.#attempts.set(userId, [...(this.#attempts.get(userId) ?? []), Date.now()]);
  }

  reset(userId: string): void {
    this.#attempts.delete(userId);
  }
}
