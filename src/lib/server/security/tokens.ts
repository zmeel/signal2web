import { createHash, randomBytes } from 'node:crypto';

/** 256 random bits: impossible to guess, so lookups need no extra slow hashing. */
export function createToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Only hashes are stored, so a stolen database contains no usable tokens. */
export function hashToken(token: string): Uint8Array {
  return createHash('sha256').update(token).digest();
}

/** Names a record. Not a secret. */
export function createId(): string {
  return randomBytes(16).toString('base64url');
}
