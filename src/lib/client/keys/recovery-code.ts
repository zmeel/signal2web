import { encode, loadSodium } from './sodium.ts';

/** Crockford's alphabet: no I, L, O or U, which are easily misread. */
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** 32 characters of 5 bits each: 160 bits, far beyond guessing. */
const length = 32;
const derivationContext = 's2wrecov';

export interface RecoverySecrets {
  /** Sent to the server to prove knowledge of the code. */
  readonly verifier: string;
  /** Never leaves the browser. Cannot be calculated from the verifier. */
  readonly wrapSecret: Uint8Array;
}

export async function createRecoveryCode(): Promise<string> {
  const sodium = await loadSodium();
  const characters = Array.from(
    { length },
    () => alphabet[sodium.randombytes_uniform(alphabet.length)]
  );
  return (characters.join('').match(/.{4}/g) ?? []).join('-');
}

/** Forgives lower case, spaces, and the letters that people confuse with digits. */
export function normaliseRecoveryCode(input: string): string | undefined {
  const code = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const isValid = code.length === length && [...code].every((char) => alphabet.includes(char));
  return isValid ? code : undefined;
}

export async function deriveRecoverySecrets(normalisedCode: string): Promise<RecoverySecrets> {
  const sodium = await loadSodium();
  // The code is random and long, so a fast hash is enough here.
  const master = sodium.crypto_generichash(sodium.crypto_kdf_KEYBYTES, normalisedCode, null);
  const derive = (id: number) =>
    sodium.crypto_kdf_derive_from_key(32, id, derivationContext, master);
  return { wrapSecret: derive(1), verifier: encode(sodium, derive(2)) };
}
