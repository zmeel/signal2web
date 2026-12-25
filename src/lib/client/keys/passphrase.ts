import { loadSodium } from './sodium.ts';

export const minimumPassphraseLength = 12;
/** The strongest of zxcvbn's five levels: safe against offline guessing. */
const requiredScore = 4;

export async function createSalt(): Promise<Uint8Array> {
  const sodium = await loadSodium();
  return sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES);
}

/** Argon2id: deliberately slow and memory-hungry, to make guessing expensive. */
export async function derivePassphraseSecret(
  passphrase: string,
  salt: Uint8Array
): Promise<Uint8Array> {
  const sodium = await loadSodium();
  return sodium.crypto_pwhash(
    32,
    // The same accented letter can be typed as different code points on different devices.
    passphrase.normalize('NFKC'),
    salt,
    sodium.crypto_pwhash_OPSLIMIT_MODERATE,
    sodium.crypto_pwhash_MEMLIMIT_MODERATE,
    sodium.crypto_pwhash_ALG_ARGON2ID13
  );
}

export async function isStrongPassphrase(passphrase: string, userName: string): Promise<boolean> {
  if (passphrase.length < minimumPassphraseLength) return false;
  const [{ ZxcvbnFactory }, { adjacencyGraphs, dictionary }] = await Promise.all([
    import('@zxcvbn-ts/core'),
    import('@zxcvbn-ts/language-common')
  ]);
  const estimator = new ZxcvbnFactory({ dictionary, graphs: adjacencyGraphs });
  return estimator.check(passphrase, [userName, 'signal2web']).score >= requiredScore;
}
