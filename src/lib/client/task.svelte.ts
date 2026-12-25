import { describeFailure } from './error-messages.ts';

/** Tracks one user action at a time: whether it is running, and what went wrong. */
export class Task {
  isRunning = $state(false);
  failure = $state('');

  /** Returns whether the action succeeded. */
  async run(action: () => Promise<unknown>): Promise<boolean> {
    if (this.isRunning) return false;
    this.isRunning = true;
    this.failure = '';
    try {
      await action();
      return true;
    } catch (error) {
      this.failure = describeFailure(error);
      return false;
    } finally {
      this.isRunning = false;
    }
  }
}
