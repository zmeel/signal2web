import type { Page } from '@playwright/test';
import { enrol } from './support/accounts.ts';
import { createInviteOnServer, forgetRecentSignIns } from './support/server.ts';
import { expect, test } from './support/test.ts';

const passphrase = 'velvet cactus orbit 72 marmalade';
const pinField = (page: Page) => page.getByLabel('PIN for this device');

async function choosePin(page: Page, pin: string, repeated = pin): Promise<void> {
  await page.getByLabel('New PIN').fill(pin);
  await page.getByLabel('Repeat the PIN').fill(repeated);
  await page.getByRole('button', { name: 'Save PIN' }).click();
}

async function setPin(page: Page, pin: string): Promise<void> {
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Set a PIN for this device' }).click();
  await choosePin(page, pin);
  await expect(page.getByText('PIN saved.')).toBeVisible();
  await page.goto('/');
}

async function enter(page: Page, pin: string): Promise<void> {
  await pinField(page).fill(pin);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
}

test('unlocks with a PIN after a reload, and after signing in again', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'), { hasPrf: false, passphrase });
  await setPin(page, '4071');
  await expect(pinField(page)).toBeFocused();
  await enter(page, '4072');
  await expect(page.getByText('That PIN is not correct.')).toBeVisible();
  await expect(pinField(page)).toBeFocused();
  await page.keyboard.type('4071');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Sign in with passkey' }).click();
  await enter(page, '4071');
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});

test('never sends the PIN to the server', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => sent.push(request.postData() ?? ''));
  await enrol(page, createInviteOnServer('admin'));
  await setPin(page, '407133129945');
  await enter(page, '407133129945');
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
  expect(sent.join('\n')).toContain('verifier');
  expect(sent.join('\n')).not.toContain('407133129945');
});

test('stops accepting PINs after five wrong ones', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await setPin(page, '4071');
  for (let count = 0; count < 5; count += 1) {
    const answer = page.waitForResponse(/\/api\/account\/pins\/.*\/unlock/);
    await enter(page, '5555');
    await answer;
    await expect(page.getByRole('alert').filter({ hasText: /PIN/ })).toBeVisible();
  }
  await expect(page.getByText('This PIN no longer works.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
  await setPin(page, '8262');
  await enter(page, '8262');
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});

test('can be skipped, changed and removed', async ({ page }) => {
  const { name } = await enrol(page, createInviteOnServer('admin'));
  await setPin(page, '4071');
  await page.getByRole('button', { name: 'Unlock another way' }).click();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  // Setting a PIN is sensitive, so this asks for the passkey first.
  forgetRecentSignIns(name);
  await page.getByRole('button', { name: 'Change PIN' }).click();
  await choosePin(page, '8262');
  await expect(page.getByText('PIN saved.')).toBeVisible();
  await page.goto('/');
  await enter(page, '8262');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /^Remove PIN/ }).click();
  await expect(page.getByRole('button', { name: 'Set a PIN for this device' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Unlock with passkey' })).toBeVisible();
  await expect(pinField(page)).toBeHidden();
});

test('refuses a PIN that is not good enough', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Set a PIN for this device' }).click();
  await choosePin(page, '123');
  await expect(page.getByText('Use 4 to 12 digits.')).toBeVisible();
  await choosePin(page, '1234');
  await expect(page.getByText('too easy to guess')).toBeVisible();
  await choosePin(page, '4071', '4072');
  await expect(page.getByText('The two PINs are different.')).toBeVisible();
});
