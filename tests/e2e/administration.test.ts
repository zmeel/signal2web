import type { Page } from '@playwright/test';
import { enrol, uniqueName } from './support/accounts.ts';
import { createInviteOnServer, forgetRecentSignIns } from './support/server.ts';
import { expect, test } from './support/test.ts';

/** Returns the name of the administrator. */
async function openUsersPage(page: Page): Promise<string> {
  const { name } = await enrol(page, createInviteOnServer('admin'), { name: uniqueName('Admin') });
  await page.getByRole('link', { name: 'Users' }).click();
  return name;
}

async function inviteUser(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Create invite' }).click();
  return page.getByTestId('invite-link').innerText();
}

test('an invited user is not an administrator', async ({ page, newDevice }) => {
  await openUsersPage(page);
  await enrol(newDevice, await inviteUser(page));
  await expect(newDevice.getByRole('link', { name: 'Users' })).toHaveCount(0);
  expect((await newDevice.goto('/admin'))?.status()).toBe(403);
});

test('disabling a user ends their session at once', async ({ page, newDevice }) => {
  await openUsersPage(page);
  const { name } = await enrol(newDevice, await inviteUser(page));
  await page.reload();
  await page.getByRole('button', { name: `Disable: ${name}` }).click();
  await expect(page.getByRole('button', { name: `Enable: ${name}` })).toBeVisible();
  await newDevice.goto('/');
  await expect(newDevice).toHaveURL('/login');
});

test('a reset user can only start again without the old messages', async ({ page, newDevice }) => {
  await openUsersPage(page);
  const { name } = await enrol(newDevice, await inviteUser(page));
  await page.reload();
  await page.getByRole('button', { name: `Reset: ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset' }).click();
  const link = await page.getByTestId('invite-link').innerText();
  await newDevice.goto(link);
  await expect(newDevice.getByText('have been deleted')).toBeVisible();
});

test('sensitive actions ask for the passkey again after a while', async ({ page }) => {
  forgetRecentSignIns(await openUsersPage(page));
  const confirmation = page.waitForResponse('/api/account/reauthenticate');
  await inviteUser(page);
  expect((await confirmation).ok()).toBe(true);
});
