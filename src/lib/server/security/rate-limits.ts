import { RateLimiterMemory, RateLimiterRes } from 'rate-limiter-flexible';

const limits = {
  /** Everything from one address, including page loads. */
  address: { points: 600, duration: 60 },
  /** Everything by one signed-in user, whatever address it comes from. */
  account: { points: 600, duration: 60 },
  /** Files that a signed-in user looks at; a page can show many pictures. */
  attachments: { points: 3000, duration: 60 },
  /** Sign-in, invite and recovery steps from one address. */
  authentication: { points: 60, duration: 300 },
  /** Recovery codes are too long to guess; this mainly makes attempts stand out. */
  recovery: { points: 10, duration: 3600 }
} as const;

export type RateLimit = keyof typeof limits;

export class RateLimits {
  readonly #limiters = new Map(
    Object.entries(limits).map(([name, limit]) => [name, new RateLimiterMemory(limit)])
  );

  /** Returns how many seconds to wait, or 0 when the request may continue. */
  async secondsToWait(limit: RateLimit, key: string): Promise<number> {
    try {
      await this.#limiters.get(limit)?.consume(key);
      return 0;
    } catch (rejection) {
      if (!(rejection instanceof RateLimiterRes)) throw rejection;
      return Math.max(1, Math.ceil(rejection.msBeforeNext / 1000));
    }
  }
}
