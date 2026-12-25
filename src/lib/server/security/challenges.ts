import { minute } from './durations.ts';

// Long enough to choose a passphrase between creating a passkey and submitting it.
const lifetime = 15 * minute;
const maximumPending = 10_000;

interface PendingChallenge {
  readonly purpose: string;
  readonly expiresAt: number;
}

/**
 * Remembers which WebAuthn challenges were issued, for what purpose, and lets each
 * be used once. Kept in memory: after a restart users simply try again.
 */
export class Challenges {
  readonly #pending = new Map<string, PendingChallenge>();

  issue(challenge: string, purpose: string): void {
    this.#makeRoom();
    this.#pending.set(challenge, { purpose, expiresAt: Date.now() + lifetime });
  }

  consume(challenge: string, purpose: string): boolean {
    const pending = this.#pending.get(challenge);
    this.#pending.delete(challenge);
    return pending !== undefined && pending.purpose === purpose && pending.expiresAt > Date.now();
  }

  /** Maps keep insertion order, so the first entries are always the oldest. */
  #makeRoom(): void {
    for (const [challenge, { expiresAt }] of this.#pending) {
      if (expiresAt > Date.now() && this.#pending.size < maximumPending) return;
      this.#pending.delete(challenge);
    }
  }
}
