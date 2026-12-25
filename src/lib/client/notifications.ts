import { ApiError, callApi } from './api.ts';

const path = '/api/account/notifications';
const workerPath = '/service-worker.js';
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
function trustedWorkerPath(): string {
  const { trustedTypes } = window as { trustedTypes?: PolicyFactory };
  const rules = { createScriptURL: () => workerPath };
  return trustedTypes?.createPolicy('service-worker', rules).createScriptURL('') ?? workerPath;
}

async function registerWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (!existing) await navigator.serviceWorker.register(trustedWorkerPath());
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
  if (subscription) await callApi('PUT', path, { endpoint: subscription.endpoint });
}

/** For when the user looks at the page, and so has seen that there is something new. */
export async function clearNotifications(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration();
  for (const notification of (await registration?.getNotifications()) ?? []) notification.close();
}
