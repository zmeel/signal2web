import { ApiError, callApi } from './api.ts';
import {
  deleteDeviceKey,
  loadDeviceKey,
  saveDeviceKey,
  type DeviceKey
} from './keys/device-store.ts';
import { lockPrivateKey, unlockPrivateKey, type KeyPair } from './keys/key-pair.ts';
import { createPinKey, derivePinSecrets } from './keys/pin.ts';
import { encode, loadSodium } from './keys/sodium.ts';
import { withRecentSignIn } from './sign-in.ts';
import { unlockedKey } from './unlocked-key.svelte.ts';

const path = '/api/account/pins';

/** A browser that cannot store keys simply has no PIN. */
export function findDeviceKey(userId: string): Promise<DeviceKey | undefined> {
  return loadDeviceKey(userId).catch(() => undefined);
}

async function createDeviceKey(): Promise<DeviceKey> {
  const sodium = await loadSodium();
  return { id: encode(sodium, sodium.randombytes_buf(16)), key: await createPinKey() };
}

/** Changes the PIN when this browser has one already, so a failed change leaves the old one. */
export async function setPin(userId: string, keyPair: KeyPair, pin: string): Promise<void> {
  const existing = await loadDeviceKey(userId);
  const deviceKey = existing ?? (await createDeviceKey());
  const { id, key } = deviceKey;
  const { verifier, wrapSecret } = await derivePinSecrets(key, pin);
  const wrap = await lockPrivateKey(keyPair, wrapSecret, 'pin');
  await withRecentSignIn(() => callApi('PUT', path, { id, verifier, wrap }));
  // Only now, because a browser with a key asks for the PIN.
  if (!existing) await keepOrUndo(userId, deviceKey);
}

async function keepOrUndo(userId: string, deviceKey: DeviceKey): Promise<void> {
  try {
    await saveDeviceKey(userId, deviceKey);
  } catch (error) {
    await callApi('DELETE', `${path}/${deviceKey.id}`);
    throw error;
  }
}

export async function unlockWithPin({ id, key }: DeviceKey, pin: string): Promise<void> {
  const { verifier, wrapSecret } = await derivePinSecrets(key, pin);
  const locked = await callApi<{ publicKey: string; ciphertext: string }>(
    'POST',
    `${path}/${id}/unlock`,
    { verifier }
  );
  unlockedKey.current = await unlockPrivateKey(locked, wrapSecret, 'pin');
}

/** Whether the PIN is gone for good: guessed too often, or removed from another device. */
export function isPinGone(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'pin_blocked';
}

export async function removePin(userId: string, id: string): Promise<void> {
  await callApi('DELETE', `${path}/${id}`);
  if ((await findDeviceKey(userId))?.id === id) await deleteDeviceKey(userId);
}
