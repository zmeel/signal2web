import { decode, encode, loadSodium, type Sodium } from './sodium.ts';

export type WrapMethod = 'passkey' | 'passphrase' | 'recovery' | 'pin';

export interface KeyPair {
  readonly publicKey: Uint8Array;
  readonly privateKey: Uint8Array;
}

export class WrongSecretError extends Error {
  override readonly name = 'WrongSecretError';
}

export async function createKeyPair(): Promise<KeyPair> {
  const sodium = await loadSodium();
  const { publicKey, privateKey } = sodium.crypto_box_keypair();
  return { publicKey, privateKey };
}

/** Bound into each lock, so the server cannot swap locks between methods or accounts. */
function lockContext(method: WrapMethod, publicKey: string): string {
  return `signal2web/private-key/v1/${method}/${publicKey}`;
}

/** Locks the private key with a 32-byte secret. Result: nonce followed by ciphertext. */
export async function lockPrivateKey(
  { publicKey, privateKey }: KeyPair,
  secret: Uint8Array,
  method: WrapMethod
): Promise<string> {
  const sodium = await loadSodium();
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const context = lockContext(method, encode(sodium, publicKey));
  const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
    privateKey,
    context,
    null,
    nonce,
    secret
  );
  return encode(sodium, new Uint8Array([...nonce, ...ciphertext]));
}

export async function unlockPrivateKey(
  locked: { publicKey: string; ciphertext: string },
  secret: Uint8Array,
  method: WrapMethod
): Promise<KeyPair> {
  const sodium = await loadSodium();
  const bytes = decode(sodium, locked.ciphertext);
  const context = lockContext(method, locked.publicKey);
  const privateKey = decrypt(sodium, bytes, context, secret);
  return { publicKey: decode(sodium, locked.publicKey), privateKey };
}

function decrypt(sodium: Sodium, bytes: Uint8Array, context: string, secret: Uint8Array) {
  const nonceLength = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
  const nonce = bytes.subarray(0, nonceLength);
  const ciphertext = bytes.subarray(nonceLength);
  try {
    return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      ciphertext,
      context,
      nonce,
      secret
    );
  } catch {
    // The library only says that authentication failed, which means a wrong secret.
    throw new WrongSecretError();
  }
}
