import { setTimeout as wait } from 'node:timers/promises';

/**
 * Something that can take minutes to load. It is loaded once at a time, in the
 * background, and nobody has to wait for longer than they are willing to.
 */
export class SlowSource<Value> {
  readonly #load: () => Promise<Value>;
  #latest: Value | undefined;
  #loading: Promise<void> | undefined;
  #startedAt = 0;
  #finishedAt = 0;
  #failure: Error | undefined;
  #isOutdated = false;

  constructor(load: () => Promise<Value>) {
    this.#load = load;
  }

  /** What was loaded last, also while a newer version is on its way. */
  get latest(): Value | undefined {
    return this.#latest;
  }

  get isLoading(): boolean {
    return this.#loading !== undefined;
  }

  /** Makes the next refresh load again, however recent the latest value is. */
  expire(): void {
    // A value that is being loaded right now can be outdated on arrival.
    this.#isOutdated = true;
    this.#finishedAt = 0;
  }

  /**
   * Loads again if the latest value is older than the given age. Waits until loading
   * has taken as long as "patience"; after that, it continues in the background.
   */
  async refresh(maximumAge: number, patience: number): Promise<void> {
    const isRecent = Date.now() - this.#finishedAt < maximumAge;
    if (!this.#loading && isRecent) return this.#reportFailure();
    this.#loading ??= this.#start();
    // Counted from the start, so a queue of messages does not wait again for each one.
    const remaining = this.#startedAt + patience - Date.now();
    if (remaining <= 0) return;
    await Promise.race([this.#loading, wait(remaining, undefined, { ref: false })]);
    this.#reportFailure();
  }

  async #start(): Promise<void> {
    this.#startedAt = Date.now();
    this.#failure = undefined;
    this.#isOutdated = false;
    try {
      this.#latest = await this.#load();
    } catch (error) {
      this.#failure = error instanceof Error ? error : new Error('Loading failed');
    }
    this.#finishedAt = this.#isOutdated ? 0 : Date.now();
    this.#loading = undefined;
  }

  /** Once, so that trying again after a failure really loads again. */
  #reportFailure(): void {
    const failure = this.#failure;
    if (!failure) return;
    this.#failure = undefined;
    this.#finishedAt = 0;
    throw failure;
  }
}
