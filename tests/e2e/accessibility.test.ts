import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { enrol } from './support/accounts.ts';
import { addAuthenticator } from './support/authenticator.ts';
import { createInviteOnServer } from './support/server.ts';
import { expect, test } from './support/test.ts';

async function expectAccessible(page: Page): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  }
}

for (const path of ['/login', '/recover', '/does-not-exist']) {
  test(`${path} has no detectable accessibility problems`, async ({ page }) => {
    await page.goto(path);
    await expectAccessible(page);
  });
}

test('pages after sign-in have no detectable accessibility problems', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('button', { name: 'Add demo chats' }).click();
  await page.getByRole('button', { name: 'Weekend hikers' }).click();
  await expect(page.getByText('Here is the packing list.')).toBeVisible();
  await expectAccessible(page);
  for (const name of ['Settings', 'Users']) {
    await page.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expectAccessible(page);
  }
});

test('an account can be set up with the keyboard alone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await addAuthenticator(page);
  await page.goto(createInviteOnServer('admin'));
  await page.getByLabel('Your name').focus();
  await page.keyboard.type(`Keyboard ${Date.now()}`);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('recovery-code')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Create passkey' })).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});
