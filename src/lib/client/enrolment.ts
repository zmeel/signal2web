import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser';
import { callApi } from './api.ts';
import {
  createKeyPair,
  lockPrivateKey,
  unlockPrivateKey,
  WrongSecretError,
  type KeyPair
} from './keys/key-pair.ts';
import type { NewPasskey } from './keys/passkey.ts';
import { createSalt, derivePassphraseSecret } from './keys/passphrase.ts';
import { deriveRecoverySecrets, normaliseRecoveryCode } from './keys/recovery-code.ts';
import { encode, loadSodium } from './keys/sodium.ts';

export type RegistrationOptions = PublicKeyCredentialCreationOptionsJSON;

/** What a new user, a reset user and a recovering user have in common. */
export interface EnrolmentTarget {
  readonly userName: string;
  readonly keyPair: KeyPair;
  requestOptions(): Promise<RegistrationOptions>;
  complete(enrolment: unknown): Promise<unknown>;
}

export async function lockForRecovery(keyPair: KeyPair, code: string) {
  const normalised = normaliseRecoveryCode(code);
  if (!normalised) throw new WrongSecretError();
  const { verifier, wrapSecret } = await deriveRecoverySecrets(normalised);
  return { verifier, wrap: await lockPrivateKey(keyPair, wrapSecret, 'recovery') };
}

export async function lockWithPassphrase(keyPair: KeyPair, passphrase: string) {
  const salt = await createSalt();
  const secret = await derivePassphraseSecret(passphrase, salt);
  const wrap = await lockPrivateKey(keyPair, secret, 'passphrase');
  return { salt: encode(await loadSodium(), salt), wrap };
}

export async function describeNewPasskey(
  keyPair: KeyPair,
  { response, secret }: NewPasskey,
  passkeyName: string
) {
  const passkeyWrap = secret ? await lockPrivateKey(keyPair, secret, 'passkey') : null;
  return { registration: response, passkeyName, passkeyWrap };
}

export async function submitEnrolment(
  { keyPair, complete }: EnrolmentTarget,
  secrets: { passkey: NewPasskey; recoveryCode: string; passphrase: string | undefined }
): Promise<void> {
  const { passkey, recoveryCode, passphrase } = secrets;
  await complete({
    ...(await describeNewPasskey(keyPair, passkey, 'First passkey')),
    publicKey: encode(await loadSodium(), keyPair.publicKey),
    recovery: await lockForRecovery(keyPair, recoveryCode),
    passphrase: passphrase ? await lockWithPassphrase(keyPair, passphrase) : null
  });
}

export async function enrolmentFromInvite(
  token: string,
  userName: string
): Promise<EnrolmentTarget> {
  const path = '/api/auth/invite';
  const identity = { token, name: userName };
  return {
    userName,
    keyPair: await createKeyPair(),
    requestOptions: () => callApi('POST', `${path}/options`, identity),
    complete: (enrolment) => callApi('POST', `${path}/complete`, { ...identity, enrolment })
  };
}

interface RecoveryStart {
  readonly registration: RegistrationOptions;
  readonly publicKey: string;
  readonly wrap: string;
}

/** Keeps the existing key pair, so all stored history stays readable. */
export async function enrolmentFromRecoveryCode(input: string): Promise<EnrolmentTarget> {
  const code = normaliseRecoveryCode(input);
  if (!code) throw new WrongSecretError();
  const { verifier, wrapSecret } = await deriveRecoverySecrets(code);
  const path = '/api/auth/recovery';
  const start = await callApi<RecoveryStart>('POST', `${path}/options`, { verifier });
  const locked = { publicKey: start.publicKey, ciphertext: start.wrap };
  return {
    userName: start.registration.user.name,
    keyPair: await unlockPrivateKey(locked, wrapSecret, 'recovery'),
    requestOptions: () => Promise.resolve(start.registration),
    complete: (enrolment) => callApi('POST', `${path}/complete`, { verifier, enrolment })
  };
}
