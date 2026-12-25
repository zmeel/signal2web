import type { LinkingFailure, LinkingStatus } from '#lib/shared/linking.ts';
import { callApi } from './api.ts';
import { withRecentSignIn } from './sign-in.ts';

const linkingPath = '/api/signal/linking';
const checkInterval = 1000;

export const failureTexts: Record<LinkingFailure, string> = {
  expired: 'Linking took too long. Try again when you have your phone at hand.',
  unavailable: 'Signal cannot be reached right now. Try again later.',
  wrong_code: 'The code was wrong too often, so the link has been removed. Try again.',
  other_account:
    'That is a different Signal account than the one linked here, so the link has been removed.'
};

/** Follows the steps of linking a Signal account, which mostly happen on the phone. */
export class Linking {
  status = $state.raw<LinkingStatus>({ state: 'idle' });
  /** The QR code no longer works, but a scan just before that can still succeed. */
  isExpired = $state(false);

  readonly #onLinked: () => void;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(onLinked: () => void) {
    this.#onLinked = onLinked;
  }

  async start(): Promise<void> {
    this.status = { state: 'idle' };
    await withRecentSignIn(() => callApi('POST', linkingPath));
    await this.#check();
  }

  async confirm(code: string): Promise<void> {
    await callApi('POST', `${linkingPath}/confirmation`, { code });
    await this.#check();
  }

  /** Also stops asking the server for news. */
  cancel(): void {
    const { state } = this.status;
    this.#stopWaiting();
    this.status = { state: 'idle' };
    if (state === 'idle') return;
    // If this fails, the server gives up by itself after a while.
    callApi('DELETE', linkingPath).catch(() => undefined);
  }

  #stopWaiting(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  async #check(): Promise<void> {
    this.#stopWaiting();
    const status = await callApi<LinkingStatus>('GET', linkingPath);
    this.status = status;
    this.isExpired = status.state === 'waiting' && Date.now() > status.expiresAt;
    if (status.state === 'idle') this.#onLinked();
    else if (status.state !== 'failed') this.#checkLater();
  }

  #checkLater(): void {
    const retry = () => this.#check().catch(() => this.#checkLater());
    this.#timer = setTimeout(retry, checkInterval);
  }
}
