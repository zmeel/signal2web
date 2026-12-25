import { chunkOverhead, chunkSize } from '../../shared/attachment-format.ts';
import { sodium } from './sodium.ts';

/** Only the owner of the matching private key can open the result; the server cannot. */
export function sealForUser(publicKey: Uint8Array, content: object): Uint8Array {
  return sodium.crypto_box_seal(JSON.stringify(content), publicKey);
}

export function createFileKey(): Uint8Array {
  return sodium.crypto_secretstream_xchacha20poly1305_keygen();
}

/** Regroups data into full chunks. The last one, possibly empty, is marked as final. */
async function* inChunks(source: AsyncIterable<Uint8Array>, size: number) {
  let pending = Buffer.alloc(0);
  for await (const part of source) {
    pending = Buffer.concat([pending, part]);
    while (pending.length > size) {
      yield { chunk: pending.subarray(0, size), isFinal: false };
      pending = pending.subarray(size);
    }
  }
  yield { chunk: pending, isFinal: true };
}

/** Yields a header, then encrypted chunks. The final mark reveals a file that was cut off. */
export async function* encryptFile(
  source: AsyncIterable<Uint8Array>,
  key: Uint8Array
): AsyncGenerator<Uint8Array> {
  const { state, header } = sodium.crypto_secretstream_xchacha20poly1305_init_push(key);
  yield header;
  for await (const { chunk, isFinal } of inChunks(source, chunkSize)) {
    const tag = isFinal
      ? sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL
      : sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE;
    yield sodium.crypto_secretstream_xchacha20poly1305_push(state, chunk, null, tag);
  }
}

/** For passing a file on to Signal. The key comes from the browser and is not stored. */
export async function* decryptFile(
  { header, body }: { header: Uint8Array; body: AsyncIterable<Uint8Array> },
  key: Uint8Array
): AsyncGenerator<Uint8Array> {
  const state = sodium.crypto_secretstream_xchacha20poly1305_init_pull(header, key);
  for await (const { chunk, isFinal } of inChunks(body, chunkSize + chunkOverhead)) {
    const result = sodium.crypto_secretstream_xchacha20poly1305_pull(state, chunk, null);
    const isMarkedFinal =
      result && result.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL;
    if (!result || isMarkedFinal !== isFinal) throw new Error('The file cannot be decrypted');
    yield result.message;
  }
}
