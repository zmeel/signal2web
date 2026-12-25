import { callApi } from './api.ts';
import { unlockPrivateKey, WrongSecretError, type WrapMethod } from './keys/key-pair.ts';
import type { UsedPasskey } from './keys/passkey.ts';
import { derivePassphraseSecret } from './keys/passphrase.ts';
import { deriveRecoverySecrets, normaliseRecoveryCode } from './keys/recovery-code.ts';
import { decode, loadSodium } from './keys/sodium.ts';
import { unlockedKey } from './unlocked-key.svelte.ts';

interface LockedKeys {
  readonly publicKey: string;
  readonly wraps: readonly {
    readonly method: WrapMethod;
    readonly passkeyId: string | null;
    readonly salt: string | null;
    readonly ciphertext: string;
  }[];
}

function fetchLockedKeys(path = '/api/account/keys'): Promise<LockedKeys> {
  return callApi('GET', path);
}

/** Returns false when this passkey can sign in but cannot unlock. */
export async function unlockWithPasskey({ response, secret }: UsedPasskey): Promise<boolean> {
  if (!secret) return false;
  const { publicKey, wraps } = await fetchLockedKeys();
  const wrap = wraps.find(({ passkeyId }) => passkeyId === response.id);
  if (!wrap) return false;
  const locked = { publicKey, ciphertext: wrap.ciphertext };
  unlockedKey.current = await unlockPrivateKey(locked, secret, 'passkey');
  return true;
}

/** The server asks for a recent sign-in first, so call this through withRecentSignIn. */
export async function unlockWithPassphrase(passphrase: string): Promise<void> {
  const { publicKey, wraps } = await fetchLockedKeys('/api/account/passphrase');
  const wrap = wraps.find(({ method }) => method === 'passphrase');
  if (!wrap?.salt) throw new WrongSecretError();
  const salt = decode(await loadSodium(), wrap.salt);
  const secret = await derivePassphraseSecret(passphrase, salt);
  const locked = { publicKey, ciphertext: wrap.ciphertext };
  unlockedKey.current = await unlockPrivateKey(locked, secret, 'passphrase');
}

export async function unlockWithRecoveryCode(input: string): Promise<void> {
  const code = normaliseRecoveryCode(input);
  if (!code) throw new WrongSecretError();
  const { publicKey, wraps } = await fetchLockedKeys();
  const wrap = wraps.find(({ method }) => method === 'recovery');
  if (!wrap) throw new WrongSecretError();
  const { wrapSecret } = await deriveRecoverySecrets(code);
  const locked = { publicKey, ciphertext: wrap.ciphertext };
  unlockedKey.current = await unlockPrivateKey(locked, wrapSecret, 'recovery');
}
