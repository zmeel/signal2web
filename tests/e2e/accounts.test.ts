import type { Page } from '@playwright/test';
import { choosePassphrase, enrol, saveRecoveryCode } from './support/accounts.ts';
import { addAuthenticator } from './support/authenticator.ts';
import { createInviteOnServer, forgetRecentSignIns } from './support/server.ts';
import { expect, test } from './support/test.ts';

const passphrase = 'velvet cactus orbit 72 marmalade';

test('states that the client is unofficial', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('Unofficial client.')).toBeVisible();
});

test('signs in and unlocks with one passkey prompt', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Sign in with passkey' }).click();
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});

test('locks again after a reload', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await page.reload();
  await expect(page.getByText('Your messages are locked')).toBeVisible();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});

test('never sends the unlock secrets to the server', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => sent.push(request.url(), request.postData() ?? ''));
  const { recoveryCode } = await enrol(page, createInviteOnServer('admin'), {
    hasPrf: false,
    passphrase
  });
  const traffic = sent.join('\n');
  expect(traffic).toContain('passphrase');
  expect(traffic).not.toContain(passphrase);
  expect(traffic).not.toContain(recoveryCode);
  expect(traffic).not.toContain(recoveryCode.replaceAll('-', ''));
});

test('does not send passkey extension results', async ({ page }) => {
  const results: unknown[] = [];
  page.on('request', (request) => {
    const body = request.postData()?.match(/"clientExtensionResults":(\{[^}]*\})/);
    if (body) results.push(body[1]);
  });
  await enrol(page, createInviteOnServer('admin'));
  await page.reload();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
  expect(results).toEqual(['{}', '{}']);
});

test('falls back to a passphrase when the passkey cannot unlock', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'), { hasPrf: false, passphrase });
  await page.reload();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await expect(page.getByText('This passkey cannot unlock messages.')).toBeVisible();
  const secret = page.getByLabel('Or enter your passphrase or recovery code');
  await secret.fill('wrong passphrase entirely');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByText('That is not correct.')).toBeVisible();
  await secret.fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});

test('asks for the passkey before a passphrase can be tried later on', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'), { hasPrf: false, passphrase });
  await page.reload();
  // Stands in for a sign-in of more than ten minutes ago.
  const refusal = { status: 403, json: { code: 'recent_sign_in_required' } };
  await page.route('/api/account/passphrase', (route) => route.fulfill(refusal), { times: 1 });
  const confirmed = page.waitForResponse('/api/account/reauthenticate');
  await page.getByLabel('Or enter your passphrase or recovery code').fill(passphrase);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  expect((await confirmed).status()).toBe(200);
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});

test('refuses a name that could imitate another', async ({ page }) => {
  await page.goto(createInviteOnServer('admin'));
  // The first letter is Cyrillic.
  await page.getByLabel('Your name').fill('\u0410dmin');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('letters from one alphabet only')).toBeVisible();
});

test('refuses a weak passphrase', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Set or change passphrase' }).click();
  await choosePassphrase(page, 'password12345');
  await page.getByRole('button', { name: 'Save passphrase' }).click();
  await expect(page.getByText('too easy to guess')).toBeVisible();
});

async function recover(page: Page, code: string): Promise<void> {
  await page.goto('/recover');
  await page.getByLabel('Recovery code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
}

test('recovers an account on a new device', async ({ page, newDevice }) => {
  const { recoveryCode } = await enrol(page, createInviteOnServer('admin'));
  await addAuthenticator(newDevice);
  await recover(newDevice, recoveryCode.toLowerCase());
  expect(await saveRecoveryCode(newDevice)).not.toBe(recoveryCode);
  await newDevice.getByRole('button', { name: 'Create passkey' }).click();
  await expect(newDevice.getByText('Your messages are unlocked.')).toBeVisible();

  // The old session, passkey and code must all have stopped working.
  await page.goto('/');
  await expect(page).toHaveURL('/login');
  await page.getByRole('button', { name: 'Sign in with passkey' }).click();
  await expect(page.getByText('That passkey was not accepted.')).toBeVisible();
  await recover(page, recoveryCode);
  await expect(page.getByText('That recovery code was not accepted.')).toBeVisible();
});

test('an invite works only once', async ({ page }) => {
  const link = createInviteOnServer('admin');
  await enrol(page, link);
  await page.goto('/login');
  await page.goto(link);
  await expect(page.getByText('This invite is not valid.')).toBeVisible();
});

test('replaces the recovery code from the settings', async ({ page }) => {
  const { recoveryCode } = await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Replace recovery code' }).click();
  const newCode = await saveRecoveryCode(page);
  await expect(page.getByText('Recovery code replaced.')).toBeVisible();
  await page.goto('/');
  const secret = page.getByLabel('Or enter your passphrase or recovery code');
  await secret.fill(recoveryCode);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByText('That is not correct.')).toBeVisible();
  await secret.fill(newCode);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
});

test('cannot remove the only passkey', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Remove: First passkey' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('This is your only passkey.')).toBeVisible();
});

test('adds a passkey on this device that unlocks, after confirming with the old one', async ({
  page
}) => {
  const device = { hasPrf: false, passphrase, transport: 'usb' } as const;
  const { name } = await enrol(page, createInviteOnServer('admin'), device);
  await page.getByRole('link', { name: 'Settings' }).click();
  forgetRecentSignIns(name);
  await page.getByLabel('Name for a new passkey').fill('My laptop');
  await page.getByRole('button', { name: 'Add on this device' }).click();
  await page.getByRole('button', { name: 'Confirm with an existing passkey' }).click();
  await expect(page.getByText('Confirmed. Now choose')).toBeVisible();
  await addAuthenticator(page);
  await page.getByRole('button', { name: 'Add on this device' }).click();
  await expect(page.getByText('It signs you in and unlocks your messages.')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'My laptop' })).not.toContainText(
    'signs in only'
  );
});

test('says so when an added passkey cannot unlock', async ({ page }) => {
  await enrol(page, createInviteOnServer('admin'));
  await addAuthenticator(page, { hasPrf: false, transport: 'usb' });
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Name for a new passkey').fill('My key');
  await page.getByRole('button', { name: 'Add somewhere else' }).click();
  await expect(page.getByText('Passkey added, but it only signs you in.')).toBeVisible();
});
