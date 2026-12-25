import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { enrol } from './support/accounts.ts';
import { createInviteOnServer } from './support/server.ts';
import { expect, test } from './support/test.ts';

async function openDemo(page: Page): Promise<void> {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('button', { name: 'Add demo chats' }).click();
  await expect(page.getByRole('button', { name: 'Weekend hikers' })).toBeVisible();
}

test('shows messages and saves an attachment', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Weekend hikers' }).click();
  await expect(page.getByText('Here is the packing list.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save packing-list.txt' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('packing-list.txt');
  expect(await readFile(await file.path(), 'utf8')).toContain('Chocolate');
});

test('a new message appears without reloading', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Mira Demo' }).click();
  await expect(page.getByText('Did you find the tent?')).toBeVisible();
  await page.getByRole('button', { name: 'Receive a demo message' }).click();
  await expect(page.getByText('This message just arrived.')).toBeVisible();
});

test('messages are still there after a reload', async ({ page }) => {
  await openDemo(page);
  await page.reload();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await page.getByRole('button', { name: 'Mira Demo' }).click();
  await expect(page.getByText('Yes, it was in the attic.')).toBeVisible();
});

test('the server sends only sealed content', async ({ page }) => {
  await openDemo(page);
  const bodies = await page.evaluate(async () => {
    const chats = await (await fetch('/api/chats')).text();
    const { id } = (JSON.parse(chats) as { chats: { id: string }[] }).chats[0] ?? { id: '' };
    return chats + (await (await fetch(`/api/chats/${id}/messages`)).text());
  });
  expect(bodies).toContain('sealed');
  expect(bodies).not.toMatch(/Mira|hikers|Chocolate|packing/);
});

test('another user cannot reach chats, messages or attachments', async ({ page, newDevice }) => {
  const paths: string[] = [];
  page.on('request', (request) => paths.push(new URL(request.url()).pathname));
  await openDemo(page);
  await page.getByRole('button', { name: 'Weekend hikers' }).click();
  await page.getByRole('button', { name: 'Save packing-list.txt' }).click();
  const isPrivate = (path: string) => /^\/api\/(chats|attachments)\/./.test(path);
  await expect.poll(() => paths.filter(isPrivate).length).toBe(2);

  await enrol(newDevice, createInviteOnServer('admin'));
  for (const path of paths.filter(isPrivate)) {
    const statusFor = (visitor: Page) =>
      visitor.evaluate(async (address) => (await fetch(address)).status, path);
    expect(await statusFor(page)).toBe(200);
    expect(await statusFor(newDevice)).toBe(404);
  }
  await expect(newDevice.getByText('There are no chats yet.')).toBeVisible();
});

test('removing the demo deletes everything', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Remove demo chats' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove demo chats' }).click();
  await expect(page.getByText('There are no chats yet.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await expect(page.getByText('There are no chats yet.')).toBeVisible();
});
