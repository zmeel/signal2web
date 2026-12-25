import { expect, test, type Page } from '@playwright/test';
import { enrol } from './support/accounts.ts';
import { expectAccessible } from './support/accessible.ts';
import { control, sentToSignal } from './support/phone.ts';
import { createInviteOnLinkedServer } from './support/server.ts';

test.use({ baseURL: 'http://localhost:4174' });
// The server links one account at a time, so these tests cannot run side by side.
test.describe.configure({ mode: 'serial' });
test.skip(
  ({ isMobile }) => isMobile,
  'The imitation of Signal is shared, so one browser tests it.'
);

/** New for every run, because the server remembers accounts of earlier runs. */
function newAccount() {
  const aci = crypto.randomUUID();
  return { number: `+1555${String(Date.now()).slice(-7)}`, aci };
}

const own = newAccount();
const mira = { sourceUuid: '00000000-0000-4000-8000-00000000000b', sourceName: 'Mira Test' };
const contact = {
  uuid: mira.sourceUuid,
  number: '',
  name: mira.sourceName,
  username: '',
  blocked: false
};

async function openLinkDialog(page: Page, label: string) {
  await page.getByRole('button', { name: label }).click();
  await expect(page.getByRole('img', { name: 'QR code to scan' })).toBeVisible();
}

async function readCode(): Promise<string> {
  const find = async () =>
    (await sentToSignal('/v2/send')).filter(({ body }) => body['number'] === own.aci);
  await expect.poll(async () => (await find()).length).toBeGreaterThan(0);
  const messages = await find();
  return /\d{6}/.exec(String(messages.at(-1)?.body['message']))?.[0] ?? '';
}

function deliver(content: object) {
  return control({ deliver: { account: own.number, envelope: { ...mira, ...content } } });
}

async function link(page: Page) {
  await openLinkDialog(page, 'Link Signal account');
  await expectAccessible(page);
  // Longer than the server waits, like the first time with many contacts.
  await control({ scan: own, contacts: [contact], contactDelay: 9000 });
  await expect(page.getByLabel('Code', { exact: true })).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('Code', { exact: true }).fill(await readCode());
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Link Signal account' })).toBeHidden();
}

async function startChat(page: Page) {
  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(page.getByText('Still collecting your contacts')).toBeVisible({ timeout: 8000 });
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill('mira');
  const choice = page.getByRole('dialog').getByRole('button', { name: 'Mira Test' });
  await expect(choice).toBeVisible({ timeout: 15_000 });
  await control({ contactDelay: 0 });
  await expectAccessible(page);
  await choice.click();
  await page.getByRole('textbox', { name: 'Message' }).fill('Hello Mira');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('feed')).toContainText('Hello Mira');
  const [message] = (await sentToSignal('/v2/send')).slice(-1);
  expect(message?.body['recipients']).toEqual([mira.sourceUuid]);
}

async function receiveCorrection(page: Page) {
  const timestamp = Date.now();
  await deliver({ dataMessage: { timestamp, message: 'Helo!' } });
  await expect(page.getByRole('feed')).toContainText('Helo!');
  const dataMessage = { timestamp: timestamp + 1, message: 'Hello!' };
  await deliver({ editMessage: { targetSentTimestamp: timestamp, dataMessage } });
  await expect(page.getByRole('feed')).toContainText('Hello!');
  await expect(page.getByRole('feed')).toContainText('Edited');
  const receipts = async () => (await sentToSignal('/v1/receipts')).length;
  await expect.poll(receipts).toBeGreaterThan(0);
}

async function acceptNewSafetyNumber(page: Page) {
  const extra = { exception: { type: 'UntrustedIdentityException' } };
  await control({ deliver: { account: own.number, envelope: mira, extra } });
  const accept = page.getByRole('button', { name: 'Accept the new safety number' });
  await expect(accept).toBeVisible();
  await expectAccessible(page);
  await accept.click();
  await expect(accept).toBeHidden();
  const accepted = await sentToSignal(`/v1/identities/${own.aci}/trust/${mira.sourceUuid}`);
  expect(accepted).toHaveLength(1);
}

async function linkAgain(page: Page) {
  await control({ forget: own.aci });
  await page.goto('/settings');
  await openLinkDialog(page, 'Link again');
  await control({ scan: own });
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('Your Signal account is linked.')).toBeVisible();
}

test('links an account, exchanges messages, and links it again', async ({ page }) => {
  await enrol(page, createInviteOnLinkedServer('admin'));
  await link(page);
  await startChat(page);
  await receiveCorrection(page);
  await acceptNewSafetyNumber(page);
  await linkAgain(page);
});

test('linking can be cancelled, taken up again and cancelled for good', async ({ page }) => {
  await enrol(page, createInviteOnLinkedServer('admin'));
  await openLinkDialog(page, 'Link Signal account');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await openLinkDialog(page, 'Link Signal account');
  await expect(page.getByText('Waiting for your phone…')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  // A scan after all is undone, which also makes room for the next attempt.
  const stranger = newAccount();
  await control({ scan: stranger });
  const removals = async () => (await sentToSignal(`/v1/devices/${stranger.aci}`)).length;
  await expect.poll(removals).toBeGreaterThan(0);
});
