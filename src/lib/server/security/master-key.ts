import { readFileSync } from 'node:fs';
import { sodium } from './sodium.ts';

const derivationContext = 's2wmastr';

function readMasterKey(path: string): Uint8Array {
  let text: string;
  try {
    text = readFileSync(path, 'utf8').trim();
  } catch {
    throw new Error('The master key file cannot be read. See the README.');
  }
  const key = Buffer.from(text, 'base64');
  // Comparing the text again catches damaged or truncated files that still decode.
  const isValid = key.length === 32 && key.toString('base64') === text;
  if (!isValid) throw new Error('The master key file must contain 32 random bytes in base64.');
  return key;
}

/**
 * Protects data that the server itself needs, such as phone numbers. It cannot open
 * messages: those are sealed to a key that only the user has.
 */
export class MasterKey {
  readonly #encryptionKey: Uint8Array;
  readonly #lookupKey: Uint8Array;

  constructor(path: string) {
    const master = readMasterKey(path);
    const derive = (id: number) =>
      sodium.crypto_kdf_derive_from_key(32, id, derivationContext, master);
    this.#encryptionKey = derive(1);
    this.#lookupKey = derive(2);
  }

  /** The context must be the same for decryption, which ties a value to its place. */
  encrypt(text: string, context: string): Uint8Array {
    const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
    const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      text,
      context,
      null,
      nonce,
      this.#encryptionKey
    );
    return Buffer.concat([nonce, ciphertext]);
  }

  decrypt(encrypted: Uint8Array, context: string): string {
    const nonceLength = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
    const plaintext = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      encrypted.subarray(nonceLength),
      context,
      encrypted.subarray(0, nonceLength),
      this.#encryptionKey
    );
    return sodium.to_string(plaintext);
  }

  /**
   * A keyed fingerprint. It lets the server recognise a contact or number that it has
   * seen before, while the database does not reveal which one it is.
   */
  fingerprint(purpose: string, ...parts: (string | number)[]): Uint8Array {
    return sodium.crypto_generichash(32, JSON.stringify([purpose, ...parts]), this.#lookupKey);
  }
}
