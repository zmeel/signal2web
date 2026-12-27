interface Job {
  readonly signal: AbortSignal;
  readonly start: () => Promise<void>;
  readonly skip: () => void;
}

/** Where to join the queue. Somebody is waiting for what goes first. */
export type Place = 'first' | 'last';

const minute = 60_000;

/** Does work in order, a few things at a time and with a maximum per minute. */
export class PacedQueue {
  readonly #atOnce: number;
  readonly #perMinute: number;
  readonly #waiting: Job[] = [];
  #running = 0;
  #startTimes: number[] = [];
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor({ atOnce, perMinute }: { atOnce: number; perMinute: number }) {
    this.#atOnce = atOnce;
    this.#perMinute = perMinute;
  }

  /** Gives nothing back when the work was no longer wanted before it was its turn. */
  add<Result>(
    work: () => Promise<Result>,
    signal: AbortSignal,
    place: Place = 'last'
  ): Promise<Result | undefined> {
    return new Promise((resolve, reject) => {
      const start = () => work().then(resolve, reject);
      const job = { signal, start, skip: () => resolve(undefined) };
      if (place === 'first') this.#waiting.unshift(job);
      else this.#waiting.push(job);
      this.#continue();
    });
  }

  #continue(): void {
    while (this.#running < this.#atOnce && this.#waiting.length > 0) {
      const pause = this.#pause();
      if (pause > 0) {
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => this.#continue(), pause);
        return;
      }
      this.#startNext();
    }
  }

  #startNext(): void {
    const job = this.#waiting.shift();
    if (!job || job.signal.aborted) return job?.skip();
    this.#running += 1;
    this.#startTimes = [...this.#startTimes, Date.now()].slice(-this.#perMinute);
    void job.start().finally(() => {
      this.#running -= 1;
      this.#continue();
    });
  }

  /** How long to wait until there is room for one more in this minute. */
  #pause(): number {
    const [first] = this.#startTimes;
    if (first === undefined || this.#startTimes.length < this.#perMinute) return 0;
    return first + minute - Date.now();
  }
}
