import { chunkOverhead, chunkSize, headerSize } from '#lib/shared/attachment-format.ts';
import type { AttachmentContent, StoredFile } from '#lib/shared/messages.ts';
import { ApiError } from '../api.ts';
import { decode, loadSodium, type Sodium } from '../keys/sodium.ts';
import { detectMedia, type MediaType } from './media.ts';

export async function decryptFile(encrypted: Uint8Array, key: string): Promise<Blob> {
  const sodium = await loadSodium();
  const header = encrypted.subarray(0, headerSize);
  const state = sodium.crypto_secretstream_xchacha20poly1305_init_pull(header, decode(sodium, key));
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let isComplete = false;
  const step = chunkSize + chunkOverhead;
  for (let start = headerSize; start < encrypted.length; start += step) {
    const { message, tag } = pull(sodium, state, encrypted.subarray(start, start + step));
    parts.push(new Uint8Array(message));
    isComplete = tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL;
  }
  if (!isComplete) throw new Error('The file is incomplete');
  // A neutral type, because the browser must never run something a sender supplied.
  return new Blob(parts, { type: 'application/octet-stream' });
}

type StreamState = ReturnType<Sodium['crypto_secretstream_xchacha20poly1305_init_pull']>;

function pull(sodium: Sodium, state: StreamState, chunk: Uint8Array) {
  const result = sodium.crypto_secretstream_xchacha20poly1305_pull(state, chunk, null);
  if (!result) throw new Error('The file was damaged or changed');
  return result;
}

/** Slashes and control characters in a sender's file name could mislead the user. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\p{C}/\\:*?"<>|]/gu, '_').replace(/^\.+/, '');
  return cleaned.slice(-100) || 'attachment';
}

export async function fetchAttachment({ id, key }: StoredFile): Promise<Blob> {
  const response = await fetch(`/api/attachments/${id}`, { cache: 'no-store' });
  if (!response.ok) throw new ApiError('not_found');
  return decryptFile(new Uint8Array(await response.arrayBuffer()), key);
}

export interface Media extends MediaType {
  readonly blob: Blob;
}

/** Returns nothing for a file that is not of a type that is safe to show. */
export async function fetchMedia(file: StoredFile): Promise<Media | undefined> {
  const blob = await fetchAttachment(file);
  const media = detectMedia(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
  return media && { ...media, blob: blob.slice(0, blob.size, media.type) };
}

export async function saveAttachment({ name, stored }: AttachmentContent): Promise<void> {
  if (!stored) return;
  const file = await fetchAttachment(stored);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = safeFileName(name);
  link.click();
  // The download needs the address for a moment after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
