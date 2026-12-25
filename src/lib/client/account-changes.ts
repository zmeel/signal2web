import { callApi } from './api.ts';
import {
  describeNewPasskey,
  lockForRecovery,
  lockWithPassphrase,
  type RegistrationOptions
} from './enrolment.ts';
import type { KeyPair } from './keys/key-pair.ts';
import { chooseDevice, createPasskey, type PasskeyPlace } from './keys/passkey.ts';
import { withRecentSignIn } from './sign-in.ts';

export interface PasskeyWish {
  readonly name: string;
  readonly place: PasskeyPlace;
}

/**
 * Returns whether the passkey can also unlock messages. This does not ask for a recent sign-in
 * by itself: two passkey prompts in a row, for two different passkeys, are hard to tell apart.
 */
export async function addPasskey(keyPair: KeyPair, wish: PasskeyWish): Promise<boolean> {
  const path = '/api/account/passkeys';
  const options = await callApi<RegistrationOptions>('POST', `${path}/options`);
  const isHere = wish.place === 'this-device';
  const passkey = await createPasskey(isHere ? chooseDevice(options) : options);
  await callApi('POST', path, await describeNewPasskey(keyPair, passkey, wish.name));
  return passkey.secret !== undefined;
}

export async function replaceRecoveryCode(keyPair: KeyPair, code: string): Promise<void> {
  const keys = await lockForRecovery(keyPair, code);
  await withRecentSignIn(() => callApi('PUT', '/api/account/recovery-code', keys));
}

export async function changePassphrase(keyPair: KeyPair, passphrase: string): Promise<void> {
  const keys = await lockWithPassphrase(keyPair, passphrase);
  await withRecentSignIn(() => callApi('PUT', '/api/account/passphrase', keys));
}
