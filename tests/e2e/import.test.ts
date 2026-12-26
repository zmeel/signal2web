import { cp } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { exportFolder } from '../support/export-folder.ts';
import { expectAccessible } from './support/accessible.ts';
import { chatButton, message, messageField, openChat, openDemo } from './support/chats.ts';
import { expect, test } from './support/test.ts';

async function openImport(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Import an export from Signal' }).click();
  await expect(page.getByRole('heading', { name: 'Import older messages' })).toBeVisible();
}

async function chooseExport(page: Page, folder = exportFolder): Promise<void> {
  await page.getByLabel('Folder with the export').setInputFiles(folder);
  await expect(page.getByRole('list', { name: 'Chats in the export' })).toBeVisible();
}

async function finishImport(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Import \d+ messages?$/ }).click();
  await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible();
}

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'Choosing a folder needs a computer');
});

test('imports older messages into new and existing chats', async ({ page }) => {
  await openDemo(page);
  await openImport(page);
  await chooseExport(page);
  await finishImport(page);
  await expect(page.getByText('15 of 15 messages checked, 15 added')).toBeVisible();
  await expect(page.getByText('1 file could not be imported.')).toBeVisible();
  await page.getByRole('button', { name: 'Go to your chats' }).click();
  await expect(chatButton(page, 'Weekend hikers')).toHaveCount(1);
  await openChat(page, 'Nora Quill');
  await expect(message(page, 'Look at this view').getByRole('img')).toBeVisible();
  await expect(message(page, 'under the piano')).toContainText('🎉');
  await expect(message(page, 'See you at eight')).toContainText('Edited');
  await expect(message(page, 'tickets.pdf')).toContainText('not in the imported export');
  await expect(chatButton(page, 'Nora Quill')).toContainText('7 Mar 2023');
});

test('adds photos to messages that were imported without them', async ({ page }, testInfo) => {
  const withoutMedia = testInfo.outputPath('signal-export');
  const filter = (path: string) => path !== join(exportFolder, 'files');
  await cp(exportFolder, withoutMedia, { recursive: true, filter });
  await openDemo(page);
  await openImport(page);
  await chooseExport(page, withoutMedia);
  await finishImport(page);
  await expect(page.getByText('2 files could not be imported.')).toBeVisible();
  await page.getByRole('button', { name: 'Import another export' }).click();
  await chooseExport(page);
  await finishImport(page);
  await expect(page.getByText('15 of 15 messages checked, 0 added')).toBeVisible();
  await expect(page.getByText('1 missing file added to messages')).toBeVisible();
  await page.getByRole('button', { name: 'Go to your chats' }).click();
  await openChat(page, 'Nora Quill');
  await expect(message(page, 'Look at this view')).toHaveCount(1);
  await expect(message(page, 'Look at this view').getByRole('img')).toBeVisible();
});

test('a group that the user left can only be read', async ({ page }) => {
  await openDemo(page);
  await openImport(page);
  await chooseExport(page);
  await expect(page.getByLabel('Which group is “Rowing club”?')).toHaveValue(/^group\.former\./);
  await finishImport(page);
  await page.getByRole('button', { name: 'Go to your chats' }).click();
  await openChat(page, 'Rowing club');
  await expect(message(page, 'The river is calm today').first()).toBeVisible();
  await expect(page.getByText('You can only read this chat')).toBeVisible();
  await expect(messageField(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Reply' })).toHaveCount(0);
});

test('imports only the chosen chats, into the chosen group', async ({ page }) => {
  await openDemo(page);
  await openImport(page);
  await chooseExport(page);
  await page.getByRole('button', { name: 'Select none' }).click();
  await expect(page.getByRole('button', { name: 'Import 0 messages' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /Rowing club/ }).check();
  await page.getByLabel('Which group is “Rowing club”?').selectOption('Book club');
  await finishImport(page);
  await page.getByRole('button', { name: 'Go to your chats' }).click();
  await expect(chatButton(page, 'Book club')).toBeVisible();
  await expect(chatButton(page, 'Rowing club')).toHaveCount(0);
  await expect(chatButton(page, 'Nora Quill')).toHaveCount(0);
  await page.getByRole('searchbox').fill('river is calm');
  await expect(page.getByText(/^2 messages found|^1 message found/)).toBeVisible();
});

test('the server never receives readable messages or files', async ({ page }) => {
  await openDemo(page);
  await openImport(page);
  const bodies: Buffer[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/import/'))
      bodies.push(request.postDataBuffer() ?? Buffer.of());
  });
  await chooseExport(page);
  await finishImport(page);
  expect(bodies.length).toBeGreaterThan(5);
  const sent = Buffer.concat(bodies).toString('latin1');
  // Long enough never to appear in encrypted content by accident.
  const startOfPicture = '\x89PNG\r\n\x1a\n';
  const secrets = ['notebook', 'Nora Quill', 'Rowing club', 'view.png', 'long story'];
  for (const secret of [...secrets, startOfPicture]) {
    expect(sent).not.toContain(secret);
  }
});

test('explains when a folder is not an export', async ({ page }) => {
  await openDemo(page);
  await openImport(page);
  await page.getByLabel('Folder with the export').setInputFiles(`${exportFolder}/files`);
  await expect(page.getByText('This is not an export from Signal.')).toBeVisible();
});

test('importing has no detectable accessibility problems', async ({ page }) => {
  await openDemo(page);
  await openImport(page);
  await expectAccessible(page);
  await chooseExport(page);
  await expectAccessible(page);
  await finishImport(page);
  await expectAccessible(page);
});
