/** Attachments are encrypted in chunks, so large files never have to fit in memory. */
export const chunkSize = 64 * 1024;
/** Extra bytes that libsodium's secretstream adds to every chunk. */
export const chunkOverhead = 17;
export const headerSize = 24;

/** Signal's own limit for attachments is about 100 MB. */
export const maximumFileSize = 100 * 1024 * 1024;

/** The size on disk, given that of the original. */
export function encryptedSize(size: number): number {
  return headerSize + size + Math.max(1, Math.ceil(size / chunkSize)) * chunkOverhead;
}
