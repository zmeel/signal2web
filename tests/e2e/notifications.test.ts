import type { Page } from '@playwright/test';
import { expectAccessible } from './support/accessible.ts';
import { enrol } from './support/accounts.ts';
import { createInviteOnServer } from './support/server.ts';
import { expect, test } from './support/test.ts';

// The smaller browser that tests normally use refuses all notifications.
test.use({ channel: 'chromium' });

/** The test browser has no push service, so its answer is invented. */
async function imitatePushService(page: Page): Promise<void> {
  await page.context().grantPermissions(['notifications']);
  await page.addInitScript(() => {
    const endpoint = `https://updates.push.services.mozilla.com/${crypto.randomUUID()}`;
    let current: { endpoint: string; unsubscribe: () => Promise<boolean> } | null = null;
    const unsubscribe = async () => {
      current = null;
      return true;
    };
    const subscribe = async () => (current = { endpoint, unsubscribe });
    Object.assign(PushManager.prototype, { subscribe, getSubscription: async () => current });
  });
}

async function openSettings(page: Page): Promise<void> {
  await imitatePushService(page);
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('link', { name: 'Settings' }).click();
}

/**
 * Waits until the browser has the notification. Asking which ones are shown any earlier
 * makes Chrome forget the one that is on its way.
 */
const nextNotification = (page: Page) =>
  page.evaluate(async () => {
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener('message', resolve, { once: true });
      navigator.serviceWorker.startMessages();
    });
    const registration = await navigator.serviceWorker.ready;
    const shown = await registration.getNotifications();
    return shown.map(({ title, body }) => ({ title, body }));
  });

/** Does what a browser does when its push service passes on a signal of the server. */
async function deliverPush(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const own = registrations.find(({ scopeURL }) => scopeURL === new URL('/', page.url()).href);
      if (own) resolve(own.registrationId);
    });
  });
  await session.send('ServiceWorker.enable');
  const registrationId = await registered;
  const origin = new URL(page.url()).origin;
  await session.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: '' });
}

test('notifications can be turned on, say nothing private, and can be turned off', async ({
  page
}) => {
  await openSettings(page);
  await expect(page.getByText('Notifications in this browser are off')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Turn on notifications' }).click();
  await expect(page.getByText('Notifications in this browser are on')).toBeVisible();
  const [shown] = await Promise.all([nextNotification(page), deliverPush(page)]);
  expect(shown).toEqual([{ title: 'New message', body: 'Open Signal2Web to read it.' }]);
  await page.getByRole('button', { name: 'Turn off notifications' }).click();
  await expect(page.getByText('Notifications in this browser are off')).toBeVisible();
});

test('a test shows how far a notification gets', async ({ page }) => {
  await openSettings(page);
  await page.getByRole('button', { name: 'Turn on notifications' }).click();
  // The invented address does not exist, or cannot be reached from here.
  await page.getByRole('button', { name: 'Send a test notification' }).click();
  await expect(page.getByText('The notification service did not accept this')).toBeVisible({
    timeout: 15_000
  });
  // Pretends that the push service did pass on the test.
  await page.route('**/api/account/notifications/test', (route) => route.fulfill({ json: {} }));
  await page.getByRole('button', { name: 'Send a test notification' }).click();
  await deliverPush(page);
  await expect(page.getByText('The test arrived in this browser')).toBeVisible();
});

test('refuses to send notifications to anything but a push service', async ({ page }) => {
  await openSettings(page);
  const status = await page.evaluate(async () => {
    const body = JSON.stringify({ endpoint: 'https://signal:8080/v1/accounts' });
    const headers = { 'content-type': 'application/json' };
    const init = { method: 'PUT', headers, body };
    return (await fetch('/api/account/notifications', init)).status;
  });
  expect(status).toBe(400);
});

test('nothing runs in the background before notifications are turned on', async ({ page }) => {
  await openSettings(page);
  const count = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistrations()).length
  );
  expect(count).toBe(0);
});
