import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
import { ApiError, callApi } from './api.ts';
import { askForPasskey, type UsedPasskey } from './keys/passkey.ts';
import { unlockWithPasskey } from './unlock.ts';

async function usePasskeyFor(path: string): Promise<UsedPasskey> {
  const options = await callApi<PublicKeyCredentialRequestOptionsJSON>(
    'POST',
    '/api/auth/login/options'
  );
  const passkey = await askForPasskey(options);
  await callApi('POST', path, { authentication: passkey.response });
  return passkey;
}

/** Signs in and, when the passkey supports it, unlocks the history in one go. */
export async function signIn(): Promise<void> {
  await unlockWithPasskey(await usePasskeyFor('/api/auth/login/complete'));
}

/** Confirms who is at the keyboard. Returns whether the history could be unlocked too. */
export async function confirmIdentity(): Promise<boolean> {
  return unlockWithPasskey(await usePasskeyFor('/api/account/reauthenticate'));
}

/** Runs a sensitive action, asking for the passkey first if the server wants that. */
export async function withRecentSignIn<Result>(action: () => Promise<Result>): Promise<Result> {
  try {
    return await action();
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'recent_sign_in_required') throw error;
    await confirmIdentity();
    return action();
  }
}
