import { callApi } from './api.ts';
import {
  describeNewPasskey,
  lockForRecovery,
  lockWithPassphrase,
  type RegistrationOptions
} from './enrolment.ts';
import type { KeyPair } from './keys/key-pair.ts';
import { createPasskey } from './keys/passkey.ts';
import { withRecentSignIn } from './sign-in.ts';

export async function addPasskey(keyPair: KeyPair, name: string): Promise<void> {
  const path = '/api/account/passkeys';
  const options = await withRecentSignIn(() =>
    callApi<RegistrationOptions>('POST', `${path}/options`)
  );
  const passkey = await createPasskey(options);
  await callApi('POST', path, await describeNewPasskey(keyPair, passkey, name));
}

export async function replaceRecoveryCode(keyPair: KeyPair, code: string): Promise<void> {
  const keys = await lockForRecovery(keyPair, code);
  await withRecentSignIn(() => callApi('PUT', '/api/account/recovery-code', keys));
}

export async function changePassphrase(keyPair: KeyPair, passphrase: string): Promise<void> {
  const keys = await lockWithPassphrase(keyPair, passphrase);
  await withRecentSignIn(() => callApi('PUT', '/api/account/passphrase', keys));
}
