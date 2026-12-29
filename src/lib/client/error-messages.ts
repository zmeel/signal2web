import { ApiError, type ApiErrorCode } from './api.ts';
import { DeviceStoreError } from './keys/device-store.ts';
import { WrongSecretError } from './keys/key-pair.ts';

const messages: Record<ApiErrorCode, string> = {
  invalid_request: 'That did not work. Reload the page and try again.',
  sign_in_required: 'Your session has ended. Sign in again.',
  sign_in_failed: 'That passkey was not accepted.',
  recent_sign_in_required: 'Confirm with your passkey to continue.',
  forbidden: 'You are not allowed to do that.',
  invite_invalid: 'This invite is not valid. It may have expired or been used already.',
  recovery_failed: 'That recovery code was not accepted.',
  not_found: 'That no longer exists. Reload the page.',
  name_taken: 'Someone else already uses that name. Choose another one.',
  name_mixes_alphabets: 'Use letters from one alphabet only, so names cannot be imitated.',
  last_passkey: 'This is your only passkey. Add another one before removing it.',
  own_account: 'You cannot do this to your own account.',
  already_linked: 'This Signal account is already in use on this server.',
  not_linked: 'Link your Signal account first.',
  linking_too_often: 'You started linking too often without finishing. Try again in an hour.',
  linking_busy: 'Another link is still being handled. Try again in a few minutes.',
  wrong_code: 'That code is not correct. Check the message in Note to Self.',
  wrong_pin: 'That PIN is not correct. After five wrong attempts in a row, it stops working.',
  pin_blocked: 'This PIN no longer works. Unlock another way, and set a new PIN in the settings.',
  identity_changed: 'The safety number of this contact changed. Accept it first.',
  too_late: 'Signal only allows this during the first 24 hours.',
  too_large: 'That is too large. The files of a message can be 100 MB together.',
  storage_full: 'Your storage on this server is full.',
  send_failed: 'Signal did not accept this. Try again later.',
  signal_unavailable: 'Signal cannot be reached right now. Try again later.',
  too_many_requests: 'Too many attempts. Wait a few minutes and try again.',
  unexpected: 'The server could not do this. Try again later.',
  push_refused:
    'The notification service did not accept this. Turn notifications off and on again.',
  push_unavailable: 'This browser could not reach its notification service. Try again later.',
  unavailable: 'The server cannot be reached. Check your connection and try again.'
};

/** Browsers report every cancelled or timed-out passkey prompt with these names. */
const cancelled = new Set(['NotAllowedError', 'AbortError']);

export function describeFailure(error: unknown): string {
  if (error instanceof ApiError) return messages[error.code];
  if (error instanceof WrongSecretError) return 'That is not correct. Check it and try again.';
  if (error instanceof DeviceStoreError)
    return 'This browser cannot keep a PIN. Private windows often do not allow it.';
  if (error instanceof Error) {
    if (cancelled.has(error.name)) return 'The passkey request was cancelled. Try again.';
    if (error.name === 'InvalidStateError')
      return 'There is already a passkey for you in that place.';
  }
  return 'Something went wrong. Try again.';
}
