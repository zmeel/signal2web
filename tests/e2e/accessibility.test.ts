import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { enrol } from './support/accounts.ts';
import { addAuthenticator } from './support/authenticator.ts';
import { chatButton, message, openChat, openDemo } from './support/chats.ts';
import { createInviteOnServer } from './support/server.ts';
import { expect, test } from './support/test.ts';

async function expectAccessible(page: Page): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    // Without motion, because colours that are still fading cannot be judged.
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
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

test('chats have no detectable accessibility problems', async ({ page }) => {
  await openDemo(page);
  await expectAccessible(page);
  await page.getByRole('searchbox').fill('chocolate');
  await expect(page.getByText('1 message found')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('list', { name: 'Found messages' }).getByRole('button').click();
  const target = message(page, 'Chocolate is the important part.');
  await target.getByRole('button', { name: 'Reply' }).click();
  await target.getByRole('button', { name: 'React' }).click();
  await expectAccessible(page);
});

test('selecting and deleting have no detectable accessibility problems', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Select chats' }).click();
  await chatButton(page, 'Book club').click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Open the archive' }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Leave the archive' }).click();
  await openChat(page, 'Weekend hikers');
  await page.getByRole('button', { name: 'Select messages' }).click();
  await page.getByRole('checkbox').last().check();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Delete…' }).click();
  await expectAccessible(page);
});

test('other pages after sign-in have no detectable accessibility problems', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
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
