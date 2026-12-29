import { expect, test } from 'vitest';
import {
  createKeyPair,
  lockPrivateKey,
  unlockPrivateKey,
  WrongSecretError
} from '../../src/lib/client/keys/key-pair.ts';
import {
  createPinKey,
  derivePinSecrets,
  isObviousPin,
  isPin
} from '../../src/lib/client/keys/pin.ts';
import { encode, loadSodium } from '../../src/lib/client/keys/sodium.ts';

test('the same PIN gives other secrets in another browser', async () => {
  const [here, there] = [await createPinKey(), await createPinKey()];
  const first = await derivePinSecrets(here, '4071');
  expect(await derivePinSecrets(here, '4071')).toEqual(first);
  expect((await derivePinSecrets(there, '4071')).verifier).not.toBe(first.verifier);
  expect(encode(await loadSodium(), first.wrapSecret)).not.toBe(first.verifier);
});

test('the browser does not reveal its key', async () => {
  await expect(crypto.subtle.exportKey('raw', await createPinKey())).rejects.toThrow();
});

test('locks the private key with the PIN', async () => {
  const [sodium, keyPair, key] = [await loadSodium(), await createKeyPair(), await createPinKey()];
  const { wrapSecret } = await derivePinSecrets(key, '4071');
  const locked = {
    publicKey: encode(sodium, keyPair.publicKey),
    ciphertext: await lockPrivateKey(keyPair, wrapSecret, 'pin')
  };
  expect(await unlockPrivateKey(locked, wrapSecret, 'pin')).toEqual(keyPair);
  const wrong = await derivePinSecrets(key, '4072');
  await expect(unlockPrivateKey(locked, wrong.wrapSecret, 'pin')).rejects.toThrow(WrongSecretError);
});

test('accepts 4 to 12 digits', () => {
  expect(['4071', '407133129945'].every(isPin)).toBe(true);
  expect(['407', '4071331299451', '40a1', ' 4071', ''].some(isPin)).toBe(false);
});

test('recognises a PIN that everybody tries first', () => {
  expect(['0000', '1234', '987654'].every(isObviousPin)).toBe(true);
  expect(['4071', '1235', '1212'].some(isObviousPin)).toBe(false);
});
