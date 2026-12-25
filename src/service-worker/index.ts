/**
 * Shows notifications while no page is open. It deliberately does nothing else: it
 * stores no pages and sees no requests, so nothing private can stay behind in it.
 */
import { self } from '$app/service-worker';

const details: NotificationOptions & { renotify: boolean } = {
  body: 'Open Signal2Web to read it.',
  icon: '/icon-192.png',
  // One notification at a time: a new one replaces the previous one, and alerts again.
  tag: 'new-message',
  renotify: true
};

async function openApp(): Promise<void> {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  await (pages[0]?.focus() ?? self.clients.openWindow('/'));
}

// Browsers require a visible notification for each signal, even while a page is open.
self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('New message', details));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openApp());
});
