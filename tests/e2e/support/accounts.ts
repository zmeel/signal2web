import { expect, type Page } from '@playwright/test';
import { addAuthenticator } from './authenticator.ts';

export interface EnrolledAccount {
  readonly name: string;
  readonly recoveryCode: string;
}

export function uniqueName(prefix: string): string {
  return `${prefix} ${crypto.randomUUID().slice(0, 8)}`;
}

/** Reads the shown recovery code and confirms that it has been saved. */
export async function saveRecoveryCode(page: Page): Promise<string> {
  const code = await page.getByTestId('recovery-code').innerText();
  await page.getByLabel('I have saved this code').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  return code;
}

export async function choosePassphrase(page: Page, passphrase: string): Promise<void> {
  await page.getByLabel('Passphrase', { exact: true }).fill(passphrase);
  await page.getByLabel('Repeat the passphrase').fill(passphrase);
}

export async function enrol(
  page: Page,
  inviteLink: string,
  { name = uniqueName('User'), hasPrf = true, passphrase = '' } = {}
): Promise<EnrolledAccount> {
  await addAuthenticator(page, { hasPrf });
  await page.goto(inviteLink);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Continue' }).click();
  const recoveryCode = await saveRecoveryCode(page);
  await page.getByRole('button', { name: 'Create passkey' }).click();
  if (!hasPrf) {
    await choosePassphrase(page, passphrase);
    await page.getByRole('button', { name: 'Finish' }).click();
  }
  await expect(page.getByText('Your messages are unlocked.')).toBeVisible();
  return { name, recoveryCode };
}
