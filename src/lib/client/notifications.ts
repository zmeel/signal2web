import { version } from '$app/env';
import { ApiError, callApi } from './api.ts';

const path = '/api/account/notifications';
/** With the version, so that no proxy can hold on to an old one. */
const workerPath = `/service-worker.js?version=${version}`;
/** Most notifications take less than a second. */
const testPeriod = 15_000;
/** Remembers in this browser who turned notifications on, for after signing in again. */
const storageKey = 'notifications-for';

interface PolicyFactory {
  createPolicy(
    name: string,
    rules: { createScriptURL: () => string }
  ): {
    createScriptURL(input: string): string;
  };
}

export type NotificationSupport = 'available' | 'blocked' | 'needs-home-screen' | 'unavailable';

export function checkNotificationSupport(): NotificationSupport {
  if ('PushManager' in window && 'serviceWorker' in navigator) {
    return Notification.permission === 'denied' ? 'blocked' : 'available';
  }
  // Only Apple's phones and tablets know this property.
  return 'standalone' in navigator ? 'needs-home-screen' : 'unavailable';
}

/** Trusted Types blocks loading scripts from text, except through a policy like this one. */
function createTrustedPath(): string {
  const { trustedTypes } = window as { trustedTypes?: PolicyFactory };
  const rules = { createScriptURL: () => workerPath };
  return trustedTypes?.createPolicy('service-worker', rules).createScriptURL('') ?? workerPath;
}

/** Remembered, because a policy can be created only once. */
let trustedPath: string | undefined;

async function registerWorker(): Promise<ServiceWorkerRegistration> {
  trustedPath ??= createTrustedPath();
  // Does nothing when this version is there already.
  await navigator.serviceWorker.register(trustedPath);
  return navigator.serviceWorker.ready;
}

async function findSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker?.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

async function subscribe(applicationServerKey: string): Promise<PushSubscription> {
  try {
    const { pushManager } = await registerWorker();
    // An older subscription can belong to another key, which browsers refuse to replace.
    await (await pushManager.getSubscription())?.unsubscribe();
    return await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  } catch {
    throw new ApiError('push_unavailable');
  }
}

/** Returns whether notifications are on now; the user can also refuse them. */
export async function turnOnNotifications(userId: string, publicKey: string): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  const { endpoint } = await subscribe(publicKey);
  await callApi('PUT', path, { endpoint });
  localStorage.setItem(storageKey, userId);
  return true;
}

export async function turnOffNotifications(): Promise<void> {
  await callApi('DELETE', path);
  localStorage.removeItem(storageKey);
  await (await findSubscription())?.unsubscribe();
}

/**
 * Notifications end with the session. This turns them on again for the same user, and
 * passes on a new address, because browsers replace theirs now and then.
 */
export async function renewNotifications(userId: string): Promise<void> {
  if (localStorage.getItem(storageKey) !== userId) return;
  const subscription = await findSubscription();
  if (!subscription) return;
  await registerWorker();
  await callApi('PUT', path, { endpoint: subscription.endpoint });
}

/**
 * Returns whether the notification reached this browser. Whether it was also shown is up
 * to the computer or phone, and cannot be found out from here.
 */
export async function testNotifications(): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  const receive = ({ data }: MessageEvent<unknown>) => data === 'push-received' && resolve(true);
  navigator.serviceWorker.addEventListener('message', receive);
  navigator.serviceWorker.startMessages();
  try {
    await callApi('POST', `${path}/test`);
    setTimeout(() => resolve(false), testPeriod);
    return await promise;
  } finally {
    navigator.serviceWorker.removeEventListener('message', receive);
  }
}

/** For when the user looks at the page, and so has seen that there is something new. */
export async function clearNotifications(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration();
  for (const notification of (await registration?.getNotifications()) ?? []) notification.close();
}
