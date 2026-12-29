import { encode, loadSodium } from './sodium.ts';

export const minimumPinLength = 4;
export const maximumPinLength = 12;

export interface PinSecrets {
  /** Sent to the server, which counts the wrong ones. */
  readonly verifier: string;
  /** Never leaves the browser. Cannot be calculated from the verifier. */
  readonly wrapSecret: Uint8Array;
}

/** Not extractable: scripts can use this key, but the browser never shows it to them. */
export function createPinKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function derive(key: CryptoKey, purpose: string, pin: string): Promise<Uint8Array> {
  const input = new TextEncoder().encode(`signal2web/pin/v1/${purpose}/${pin}`);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, input));
}

/** Without the key of this browser, nobody can try PINs, not even the server. */
export async function derivePinSecrets(key: CryptoKey, pin: string): Promise<PinSecrets> {
  const [verifier, wrapSecret] = await Promise.all([
    derive(key, 'verifier', pin),
    derive(key, 'wrap', pin)
  ]);
  return { verifier: encode(await loadSodium(), verifier), wrapSecret };
}

export function isPin(text: string): boolean {
  return new RegExp(`^[0-9]{${minimumPinLength},${maximumPinLength}}$`).test(text);
}

/** Such as 1111, 1234 and 9876: what someone would try first. */
export function isObviousPin(pin: string): boolean {
  const steps = [...pin].slice(1).map((digit, index) => Number(digit) - Number(pin[index]));
  return [-1, 0, 1].some((step) => steps.every((other) => other === step));
}
