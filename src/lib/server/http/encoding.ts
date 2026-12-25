export function decodeBytes(text: string): Uint8Array {
  return Buffer.from(text, 'base64url');
}

export function encodeBytes(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}
