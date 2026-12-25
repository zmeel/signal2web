import { chunkSize } from '#lib/shared/attachment-format.ts';
import { encode, loadSodium } from '../keys/sodium.ts';

/** Seals something the way the server does with new messages: only the user can open it. */
export async function seal(content: object, publicKey: Uint8Array): Promise<string> {
  const sodium = await loadSodium();
  return encode(sodium, sodium.crypto_box_seal(JSON.stringify(content), publicKey));
}

export async function createId(): Promise<string> {
  const sodium = await loadSodium();
  return encode(sodium, sodium.randombytes_buf(16));
}

/** Encrypts a file the way the server does. The key goes into the sealed message. */
export async function encryptFile(file: Blob): Promise<{ encrypted: Blob; key: string }> {
  const sodium = await loadSodium();
  const key = sodium.crypto_secretstream_xchacha20poly1305_keygen();
  const { state, header } = sodium.crypto_secretstream_xchacha20poly1305_init_push(key);
  const parts: BlobPart[] = [new Uint8Array(header)];
  // An empty file still needs one chunk, for the mark that says it is complete.
  const chunks = Math.max(1, Math.ceil(file.size / chunkSize));
  for (let index = 0; index < chunks; index += 1) {
    const slice = file.slice(index * chunkSize, (index + 1) * chunkSize);
    const chunk = new Uint8Array(await slice.arrayBuffer());
    const tag =
      index === chunks - 1
        ? sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL
        : sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE;
    const sealed = sodium.crypto_secretstream_xchacha20poly1305_push(state, chunk, null, tag);
    parts.push(new Uint8Array(sealed));
  }
  return { encrypted: new Blob(parts), key: encode(sodium, key) };
}
