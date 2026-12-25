import { randomInt, timingSafeEqual } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  confirmationCodeLength,
  type LinkingFailure,
  type LinkingStatus
} from '../../shared/linking.ts';
import type { AppContext } from '../app-context.ts';
import { recordAudit } from '../accounts/audit-log.ts';
import { describeError, log } from '../logger.ts';
import { RequestError } from '../request-error.ts';
import { minute, second } from '../security/durations.ts';
import { isDemoAccount } from '../signal/demo-gateway.ts';
import type { SignalDevices } from '../signal/gateway.ts';
import { LinkingLimit } from './linking-limit.ts';
import { findSignalAccount, listSignalAccounts } from './signal-accounts.ts';
import type { SignalConnections } from './signal-connections.ts';

const defaultTiming = {
  /** signal-cli stops waiting for a scan after two minutes. */
  scanPeriod: 110 * second,
  /** After the scan, exchanging keys and contacts takes a while. */
  finishPeriod: 40 * second,
  confirmationPeriod: 5 * minute,
  checkInterval: second
};
const maximumWrongCodes = 5;

interface Attempt {
  readonly userId: string;
  uri: string;
  expiresAt: number;
  /** Nobody waits for this one any more, but its QR code may still be scanned. */
  isAbandoned: boolean;
  /** Known once somebody scanned the QR code. */
  accountId?: string;
  code?: string;
  wrongCodes: number;
}

function createCode(): string {
  return String(randomInt(10 ** confirmationCodeLength)).padStart(confirmationCodeLength, '0');
}

function describeCode(code: string): string {
  return [
    `Your Signal2Web code is ${code}.`,
    'Only enter it if you scanned a QR code on your own Signal2Web page just now.',
    'If you did not, open Settings, Linked devices and unlink Signal2Web.'
  ].join(' ');
}

/**
 * Links Signal accounts to users, one at a time. The service cannot tell which QR code
 * was scanned, so with two attempts at once an account could end up with the wrong user.
 */
export class DeviceLinking {
  readonly #context: AppContext;
  readonly #devices: SignalDevices;
  readonly #connections: SignalConnections;
  readonly #timing: typeof defaultTiming;
  readonly #failures = new Map<string, LinkingFailure>();
  readonly #limit = new LinkingLimit();
  #attempt: Attempt | undefined;

  constructor(
    context: AppContext,
    devices: SignalDevices,
    connections: SignalConnections,
    timing = defaultTiming
  ) {
    this.#context = context;
    this.#devices = devices;
    this.#connections = connections;
    this.#timing = timing;
  }

  status(userId: string): LinkingStatus {
    const attempt = this.#findAttempt(userId);
    const reason = this.#failures.get(userId);
    if (attempt?.code) return { state: 'confirming' };
    if (attempt?.uri) {
      return { state: 'waiting', uri: attempt.uri, expiresAt: attempt.expiresAt };
    }
    return reason ? { state: 'failed', reason } : { state: 'idle' };
  }

  async start(userId: string): Promise<void> {
    this.#failures.delete(userId);
    if (this.#attempt) return this.#resume(this.#attempt, userId);
    this.#requirePermission(userId);
    // Claimed before the first pause, so two requests can never both continue.
    const attempt = { userId, uri: '', expiresAt: 0, isAbandoned: false, wrongCodes: 0 };
    this.#attempt = attempt;
    try {
      await this.#showCode(attempt);
    } catch (error) {
      this.#attempt = undefined;
      log('linking_failed', describeError(error));
      throw new RequestError('signal_unavailable');
    }
  }

  #requirePermission(userId: string): void {
    // Demo chats have to be removed first, so they never end up among real ones.
    if (isDemoAccount(this.#findLinkedId(userId) ?? '')) throw new RequestError('already_linked');
    if (this.#limit.isReached(userId)) throw new RequestError('linking_too_often');
  }

  async #showCode(attempt: Attempt): Promise<void> {
    await this.#removeOldLink(attempt.userId);
    await this.removeUnknownAccounts();
    const known = await this.#devices.listAccounts();
    attempt.uri = await this.#devices.startLinking();
    attempt.expiresAt = Date.now() + this.#timing.scanPeriod;
    // Only now, so problems with the service do not count.
    this.#limit.count(attempt.userId);
    this.#inBackground(this.#waitForScan(attempt, known));
  }

  /** The QR code cannot be withdrawn, so a new attempt continues with the same one. */
  #resume(attempt: Attempt, userId: string): void {
    const isUsable = attempt.accountId || Date.now() < attempt.expiresAt;
    if (attempt.userId !== userId || !isUsable) throw new RequestError('linking_busy');
    attempt.isAbandoned = false;
  }

  async cancel(userId: string): Promise<void> {
    this.#failures.delete(userId);
    const attempt = this.#findAttempt(userId);
    if (attempt?.accountId) await this.#discard(attempt);
    else if (attempt) attempt.isAbandoned = true;
  }

  /** Finishes linking. Only whoever holds the phone of the account can know the code. */
  async confirm(userId: string, code: string): Promise<void> {
    const attempt = this.#findAttempt(userId);
    if (!attempt?.accountId || !attempt.code) throw new RequestError('not_found');
    if (!timingSafeEqual(Buffer.from(code), Buffer.from(attempt.code))) {
      attempt.wrongCodes += 1;
      if (attempt.wrongCodes >= maximumWrongCodes) await this.#fail(attempt, 'wrong_code');
      throw new RequestError('wrong_code');
    }
    this.#attempt = undefined;
    await this.#connections.link({ userId, accountId: attempt.accountId });
    this.#limit.reset(userId);
    this.#audit('signal_linked', userId);
  }

  /**
   * Removes accounts that belong to nobody here, such as after an interrupted attempt.
   * Their device keys could otherwise stay on the server without anyone knowing.
   */
  async removeUnknownAccounts(): Promise<void> {
    const { database, masterKey } = this.#context;
    const owned = listSignalAccounts(database, masterKey).map(({ accountId }) => accountId);
    for (const accountId of await this.#devices.listAccounts()) {
      if (!owned.includes(accountId)) await this.#devices.removeAccount(accountId);
    }
  }

  #findAttempt(userId: string): Attempt | undefined {
    const attempt = this.#attempt;
    return attempt?.userId === userId && !attempt.isAbandoned ? attempt : undefined;
  }

  #findLinkedId(userId: string): string | undefined {
    const { database, masterKey } = this.#context;
    return findSignalAccount(database, masterKey, userId)?.accountId;
  }

  /** The service refuses to link an account again while it still has the old keys. */
  async #removeOldLink(userId: string): Promise<void> {
    const accountId = this.#findLinkedId(userId);
    if (accountId) await this.#devices.removeAccount(accountId);
  }

  async #waitForScan(attempt: Attempt, known: readonly string[]): Promise<void> {
    const deadline = attempt.expiresAt + this.#timing.finishPeriod;
    while (Date.now() < deadline) {
      await wait(this.#timing.checkInterval, undefined, { ref: false });
      const accountId = await this.#findNewAccount(known);
      if (accountId) return this.#continueWith(attempt, accountId);
    }
    this.#end(attempt, 'expired');
  }

  async #findNewAccount(known: readonly string[]): Promise<string | undefined> {
    // A short interruption is no reason to give up; the deadline still holds.
    const accounts = await this.#devices.listAccounts().catch(() => []);
    return accounts.find((accountId) => !known.includes(accountId));
  }

  async #continueWith(attempt: Attempt, accountId: string): Promise<void> {
    attempt.accountId = accountId;
    if (attempt.isAbandoned) return this.#discard(attempt);
    const linkedId = this.#findLinkedId(attempt.userId);
    if (linkedId) return this.#restore(attempt, linkedId);
    const code = createCode();
    const message = { chatAddress: accountId, text: describeCode(code), quote: undefined };
    try {
      await this.#context.signal.send(accountId, { ...message, attachments: [] });
      attempt.code = code;
      const expire = () => this.#inBackground(this.#fail(attempt, 'expired'));
      setTimeout(expire, this.#timing.confirmationPeriod).unref();
    } catch (error) {
      log('linking_failed', describeError(error));
      await this.#fail(attempt, 'unavailable');
    }
  }

  /** The user proved before that this account is theirs, so no code is needed. */
  async #restore(attempt: Attempt, linkedId: string): Promise<void> {
    const { userId, accountId } = attempt;
    if (accountId !== linkedId) return this.#fail(attempt, 'other_account');
    this.#attempt = undefined;
    await this.#connections.connect({ userId, accountId });
    this.#limit.reset(userId);
    this.#audit('signal_linked_again', userId);
  }

  async #fail(attempt: Attempt, reason: LinkingFailure): Promise<void> {
    if (this.#attempt !== attempt) return;
    this.#audit('signal_linking_failed', attempt.userId);
    this.#end(attempt, reason);
    await this.#removeFromService(attempt);
  }

  async #discard(attempt: Attempt): Promise<void> {
    this.#attempt = undefined;
    await this.#removeFromService(attempt);
  }

  #end(attempt: Attempt, reason: LinkingFailure): void {
    this.#attempt = undefined;
    if (!attempt.isAbandoned) this.#failures.set(attempt.userId, reason);
  }

  async #removeFromService({ accountId }: Attempt): Promise<void> {
    if (!accountId) return;
    try {
      await this.#devices.removeAccount(accountId);
    } catch (error) {
      // Tried again before the next attempt, and when the app starts.
      log('linking_failed', describeError(error));
    }
  }

  /** Nobody waits for the result, so an unexpected failure must end up in the log. */
  #inBackground(work: Promise<void>): void {
    work.catch((error: unknown) => {
      this.#attempt = undefined;
      log('linking_failed', describeError(error));
    });
  }

  #audit(event: 'signal_linked' | 'signal_linked_again' | 'signal_linking_failed', id: string) {
    recordAudit(this.#context.database, event, { actorId: id, subjectId: id });
  }
}
