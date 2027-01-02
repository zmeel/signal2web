import { minute } from '../security/durations.ts';
import type { IncomingReceipt } from '../signal/gateway.ts';

interface Waiting {
  readonly userId: string;
  readonly receipt: IncomingReceipt;
  readonly until: number;
}

const patience = 10 * minute;
const maximumWaiting = 1000;

/**
 * Remembers receipts for messages that are not stored. Somebody can have received a message
 * that the user sent from their phone before Signal tells this app about that message.
 */
export class EarlyReceipts {
  #waiting: readonly Waiting[] = [];

  keep(userId: string, receipt: IncomingReceipt): void {
    const now = Date.now();
    const recent = this.#waiting.filter(({ until }) => until > now);
    // Most of them never find their message, such as those for messages from before linking.
    this.#waiting = [...recent, { userId, receipt, until: now + patience }].slice(-maximumWaiting);
  }

  find(userId: string, chatAddress: string, sentAt: number): IncomingReceipt[] {
    return this.#waiting
      .filter((one) => one.userId === userId)
      .map(({ receipt }) => receipt)
      .filter((one) => one.chatAddresses.includes(chatAddress) && one.sentAts.includes(sentAt));
  }
}
