import type { Page } from '@playwright/test';
import { groupFiles, longText, makeExport } from '../support/whatsapp-export.ts';
import { expectAccessible } from './support/accessible.ts';
import { enrol } from './support/accounts.ts';
import { mediaTiles, message, openShared, unlockAgain } from './support/chats.ts';
import { createInviteOnServer } from './support/server.ts';
import { expect, test } from './support/test.ts';

interface Upload {
  readonly name?: string;
  readonly files?: Parameters<typeof makeExport>[0];
}

/** On purpose without a Signal account, because none is needed. */
async function openWhatsApp(page: Page): Promise<void> {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('link', { name: 'WhatsApp' }).click();
  await expect(page.getByRole('heading', { name: 'Add a chat' })).toBeVisible();
}

async function chooseExports(page: Page, ...uploads: Upload[]): Promise<void> {
  await page.getByLabel('ZIP files from WhatsApp').setInputFiles(
    uploads.map(({ name = 'WhatsApp Chat - Roeiclub.zip', files = groupFiles }) => {
      return { name, mimeType: 'application/zip', buffer: makeExport(files) };
    })
  );
  await expect(page.getByRole('heading', { name: 'Check what you add' })).toBeVisible();
}

async function finishAdding(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Add chats?$/ }).click();
  await expect(page.getByRole('heading', { name: 'Added', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Go to your WhatsApp chats' }).click();
}

async function addGroup(page: Page): Promise<void> {
  await chooseExports(page, {});
  await page.getByLabel('Which name is yours?').selectOption('Mira Zandstra');
  await finishAdding(page);
}

async function addLongChat(page: Page): Promise<void> {
  const files = { '_chat.txt': longText(1500) };
  await chooseExports(page, { name: 'WhatsApp Chat - Nora Quill.zip', files });
  await expect(page.getByLabel('Which name is yours?')).toHaveValue('1');
  await finishAdding(page);
}

async function openStored(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: new RegExp(`^(\\S+ )?${title} \\d+ message`) }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test('adds a chat from WhatsApp and shows it as a conversation', async ({ page }) => {
  await openWhatsApp(page);
  await addGroup(page);
  await openStored(page, 'Roeiclub');
  await expect(message(page, 'Wat een uitzicht').getByRole('img')).toBeVisible();
  await expect(message(page, 'De steiger is om')).toContainText('Edited');
  await expect(message(page, 'Wie gaat er zaterdag')).toContainText('Joost de Graaf');
  await expect(page.getByText('Joost de Graaf heeft deze groep gemaakt')).toBeVisible();
  await expect(message(page, 'afbeelding weggelaten')).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Reply|React|Select)/ })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save 00000008-Rooster.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('00000008-Rooster.pdf');
});

test('searches the whole chat and jumps to what was found', async ({ page }) => {
  await openWhatsApp(page);
  await addLongChat(page);
  await openStored(page, 'Nora Quill');
  await expect(message(page, 'nummer 1500')).toBeInViewport();
  await page.getByRole('searchbox').fill('nummer 73');
  await expect(page.getByText('25 messages found')).toBeVisible();
  await page.getByRole('button', { name: /nummer 73$/ }).click();
  await expect(message(page, /nummer 73\b/)).toBeInViewport();
  await expect(message(page, /nummer 73\b/)).toBeFocused();
  await expect(message(page, /nummer 74\b/)).toBeVisible();
  await page.getByRole('button', { name: 'Go to the newest messages' }).click();
  await expect(message(page, 'nummer 1500')).toBeInViewport();
  await page.getByRole('searchbox').fill('nummer');
  await expect(page.getByText('1500 messages found')).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Found messages' }).getByRole('listitem')
  ).toHaveCount(100);
});

test('scrolls back through a long chat', async ({ page }) => {
  await openWhatsApp(page);
  await addLongChat(page);
  await openStored(page, 'Nora Quill');
  await expect(message(page, 'nummer 1500')).toBeInViewport();
  for (const number of [1451, 1401, 1351]) {
    await message(page, `nummer ${number}`).scrollIntoViewIfNeeded();
    await expect(message(page, `nummer ${number}`)).toBeInViewport();
    await expect(message(page, `nummer ${number - 1}`)).toBeVisible();
  }
});

test('shows the pictures, files and links of a chat', async ({ page }) => {
  await openWhatsApp(page);
  await addGroup(page);
  await openStored(page, 'Roeiclub');
  await openShared(page);
  await expect(mediaTiles(page)).toHaveCount(1);
  await expect(mediaTiles(page).locator('img')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Files/ }).click();
  await expect(page.getByRole('button', { name: 'Save 00000008-Rooster.pdf' })).toBeVisible();
  await page.getByRole('button', { name: /^Links/ }).click();
  await expect(page.getByRole('link', { name: 'https://example.com/rooster' })).toBeVisible();
  await page.getByRole('button', { name: /^Media/ }).click();
  await mediaTiles(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Show in chat' }).click();
  await expect(message(page, 'Wat een uitzicht')).toBeFocused();
  // One step back leads to the list, and not to the pictures.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'WhatsApp chats' })).toBeVisible();
});

test('a chat keeps its place while its pictures are on the screen', async ({ page }) => {
  await openWhatsApp(page);
  await addLongChat(page);
  await openStored(page, 'Nora Quill');
  await message(page, 'nummer 1451').scrollIntoViewIfNeeded();
  await expect(message(page, 'nummer 1450')).toBeVisible();
  const place = () => message(page, 'nummer 1451').boundingBox();
  const before = await place();
  await openShared(page);
  await expect(page.getByText('There are no pictures or videos in this chat.')).toBeVisible();
  await expect(page.getByRole('feed')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the chat' }).click();
  await expect(page.getByRole('button', { name: 'Media, files and links' })).toBeFocused();
  expect(await place()).toEqual(before);
});

test('the chats are there again after unlocking, and can be deleted', async ({ page }) => {
  await openWhatsApp(page);
  await addGroup(page);
  await unlockAgain(page);
  await openStored(page, 'Roeiclub');
  await page.getByRole('button', { name: 'Back to your WhatsApp chats' }).click();
  await page.getByRole('button', { name: 'Delete: Roeiclub' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Here you can keep chats')).toBeVisible();
});

test('warns when a newer export would cost older messages', async ({ page }) => {
  await openWhatsApp(page);
  await addGroup(page);
  const lines = groupFiles['_chat.txt'].split('\r\n').slice(8);
  await chooseExports(page, { files: { '_chat.txt': lines.join('\r\n') } });
  await expect(
    page.getByText(/^Replacing it deletes the messages before 2 Apr 2023/)
  ).toBeVisible();
  const replace = page.getByRole('checkbox', { name: /Replace the chat/ });
  await expect(replace).not.toBeChecked();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await chooseExports(page, {});
  await expect(replace).toBeChecked();
  await finishAdding(page);
  await expect(page.getByRole('button', { name: /Roeiclub \d+ messages/ })).toHaveCount(1);
});

test('adds several chats together, and explains what it cannot read', async ({ page }) => {
  await openWhatsApp(page);
  const files = { '_chat.txt': longText(20) };
  const wrong = { name: 'holiday.zip', files: { 'view.jpg': 'picture' } };
  await chooseExports(page, {}, { name: 'WhatsApp Chat - Nora Quill.zip', files }, wrong);
  await expect(page.getByText('“holiday.zip” is not an export from WhatsApp')).toBeVisible();
  await page.getByLabel('Which name is yours?').first().selectOption('Mira Zandstra');
  await finishAdding(page);
  await expect(page.getByRole('button', { name: /\d+ messages/ })).toHaveCount(2);
});

test('the server never receives readable messages or files', async ({ page }) => {
  await openWhatsApp(page);
  const bodies: Buffer[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/whatsapp/')) {
      bodies.push(request.postDataBuffer() ?? Buffer.of());
    }
  });
  await addGroup(page);
  expect(bodies.length).toBeGreaterThan(4);
  const sent = Buffer.concat(bodies).toString('latin1');
  for (const secret of ['Roeiclub', 'Mira Zandstra', 'sleutel', 'PHOTO', '\x89PNG\r\n\x1a\n']) {
    expect(sent).not.toContain(secret);
  }
});

test('another user cannot fetch the files', async ({ page, newDevice }) => {
  await openWhatsApp(page);
  const upload = page.waitForResponse((response) => response.url().endsWith('/files'));
  await addGroup(page);
  const { id } = (await (await upload).json()) as { id: string };
  const fetchFile = (path: string) => fetch(path).then(({ status }) => status);
  expect(await page.evaluate(fetchFile, `/api/attachments/${id}`)).toBe(200);
  await enrol(newDevice, createInviteOnServer('admin'));
  expect(await newDevice.evaluate(fetchFile, `/api/attachments/${id}`)).toBe(404);
});

test('the WhatsApp pages have no detectable accessibility problems', async ({ page }) => {
  await openWhatsApp(page);
  await expectAccessible(page);
  await addGroup(page);
  await expectAccessible(page);
  await openStored(page, 'Roeiclub');
  await expectAccessible(page);
  await page.getByRole('searchbox').fill('steiger');
  await expect(page.getByText('1 message found')).toBeVisible();
  await expectAccessible(page);
});
