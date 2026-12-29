/** A key that the browser can use but not reveal, and the name the server knows it by. */
export interface DeviceKey {
  readonly id: string;
  readonly key: CryptoKey;
}

export class DeviceStoreError extends Error {
  override readonly name = 'DeviceStoreError';
}

const storeName = 'device-keys';

function finish<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new DeviceStoreError());
  });
}

function openStore(): Promise<IDBDatabase> {
  const request = indexedDB.open('signal2web', 1);
  request.onupgradeneeded = () => request.result.createObjectStore(storeName);
  return finish(request);
}

async function useStore<Result>(
  mode: IDBTransactionMode,
  use: (store: IDBObjectStore) => IDBRequest<Result>
): Promise<Result> {
  let database: IDBDatabase | undefined;
  try {
    database = await openStore();
    return await finish(use(database.transaction(storeName, mode).objectStore(storeName)));
  } catch {
    // Browsers have many different errors for "not in a private window".
    throw new DeviceStoreError();
  } finally {
    database?.close();
  }
}

/** Every user of this browser has a key of their own. */
export async function loadDeviceKey(userId: string): Promise<DeviceKey | undefined> {
  return useStore('readonly', (store) => store.get(userId) as IDBRequest<DeviceKey | undefined>);
}

export async function saveDeviceKey(userId: string, deviceKey: DeviceKey): Promise<void> {
  await useStore('readwrite', (store) => store.put(deviceKey, userId));
}

export async function deleteDeviceKey(userId: string): Promise<void> {
  await useStore('readwrite', (store) => store.delete(userId));
}
