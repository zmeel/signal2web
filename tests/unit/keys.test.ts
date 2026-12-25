import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import {
  createKeyPair,
  lockPrivateKey,
  unlockPrivateKey,
  WrongSecretError
} from '../../src/lib/client/keys/key-pair.ts';
import {
  createSalt,
  derivePassphraseSecret,
  isStrongPassphrase
} from '../../src/lib/client/keys/passphrase.ts';
import {
  createRecoveryCode,
  deriveRecoverySecrets,
  normaliseRecoveryCode
} from '../../src/lib/client/keys/recovery-code.ts';
import { encode, loadSodium } from '../../src/lib/client/keys/sodium.ts';

async function createLockedKey() {
  const keyPair = await createKeyPair();
  const secret = new Uint8Array(randomBytes(32));
  const ciphertext = await lockPrivateKey(keyPair, secret, 'passkey');
  const publicKey = encode(await loadSodium(), keyPair.publicKey);
  return { keyPair, secret, locked: { publicKey, ciphertext } };
}

test('unlocks with the same secret', async () => {
  const { keyPair, secret, locked } = await createLockedKey();
  expect(await unlockPrivateKey(locked, secret, 'passkey')).toEqual(keyPair);
});

test('rejects another secret, method or account', async () => {
  const { secret, locked } = await createLockedKey();
  const other = await createLockedKey();
  const swapped = { ...locked, publicKey: other.locked.publicKey };
  const attempts = [
    unlockPrivateKey(locked, other.secret, 'passkey'),
    unlockPrivateKey(locked, secret, 'recovery'),
    unlockPrivateKey(swapped, secret, 'passkey')
  ];
  for (const attempt of attempts) await expect(attempt).rejects.toThrow(WrongSecretError);
});

test('creates different recovery codes that survive sloppy typing', async () => {
  const code = await createRecoveryCode();
  expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
  expect(await createRecoveryCode()).not.toBe(code);
  const sloppy = code.toLowerCase().replaceAll('0', 'o').replaceAll('1', 'l').replaceAll('-', ' ');
  expect(normaliseRecoveryCode(sloppy)).toBe(code.replaceAll('-', ''));
  expect(normaliseRecoveryCode(code.slice(1))).toBeUndefined();
});

test('the verifier sent to the server differs from the secret that unlocks', async () => {
  const code = normaliseRecoveryCode(await createRecoveryCode()) ?? '';
  const { verifier, wrapSecret } = await deriveRecoverySecrets(code);
  expect(verifier).not.toBe(encode(await loadSodium(), wrapSecret));
  expect((await deriveRecoverySecrets(code)).verifier).toBe(verifier);
});

// Deriving is slow on purpose, and a busy machine makes it slower still.
test(
  'derives the same secret for the same letters in a different encoding',
  { timeout: 30_000 },
  async () => {
    const salt = await createSalt();
    const composed = await derivePassphraseSecret('caf\u00e9 terrace', salt);
    const decomposed = await derivePassphraseSecret('cafe\u0301 terrace', salt);
    expect(decomposed).toEqual(composed);
  }
);

test('judges passphrases by how guessable they are', async () => {
  expect(await isStrongPassphrase('Password1234!', 'Alice')).toBe(false);
  expect(await isStrongPassphrase('short', 'Alice')).toBe(false);
  expect(await isStrongPassphrase('velvet cactus orbit 72 marmalade', 'Alice')).toBe(true);
});
