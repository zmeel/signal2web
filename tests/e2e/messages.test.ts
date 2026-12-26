import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { enrol } from './support/accounts.ts';
import {
  chatButton,
  message,
  openChat,
  openDemo,
  mediaTiles,
  openShared,
  unlockAgain
} from './support/chats.ts';
import { createInviteOnServer } from './support/server.ts';
import { expect, test } from './support/test.ts';

test('shows messages and saves an attachment', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  await expect(message(page, 'Chocolate is the important part.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save packing-list.txt' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('packing-list.txt');
  expect(await readFile(await file.path(), 'utf8')).toContain('Chocolate');
});

test('a new message appears without reloading', async ({ page, isMobile }) => {
  await openDemo(page);
  await openChat(page, 'Mira Demo');
  if (isMobile) await page.getByRole('button', { name: 'Back to chats' }).click();
  await page.getByRole('button', { name: 'Receive a demo message' }).click();
  await expect(chatButton(page, 'Mira Demo')).toContainText('This message just arrived.');
  if (isMobile) await openChat(page, 'Mira Demo');
  await expect(message(page, 'This message just arrived.')).toBeVisible();
});

test('messages are still there after a reload', async ({ page }) => {
  await openDemo(page);
  await unlockAgain(page);
  await openChat(page, 'Mira Demo');
  await expect(message(page, 'Yes, it was in the attic.')).toBeVisible();
});

test('the server sends only sealed content', async ({ page }) => {
  await openDemo(page);
  const bodies = await page.evaluate(async () => {
    const paths = ['/api/chats', '/api/messages'];
    return Promise.all(paths.map(async (path) => (await fetch(path)).text()));
  });
  expect(bodies.join()).toContain('sealed');
  // A short word can appear in sealed content by chance, but one with a space cannot.
  expect(bodies.join()).not.toMatch(/Mira Demo|Weekend hikers|Chocolate is|packing list|👍/);
});

/** Collects addresses under which this page fetches private data. */
function watchPrivatePaths(page: Page): Set<string> {
  const paths = new Set<string>();
  page.on('request', (request) => {
    const { pathname, search } = new URL(request.url());
    const path = pathname + search;
    if (
      request.method() === 'GET' &&
      /^\/api\/(chats\/|attachments\/|messages\?chat=)./.test(path)
    ) {
      paths.add(path);
    }
  });
  return paths;
}

test('another user cannot read chats, messages or attachments', async ({ page, newDevice }) => {
  const paths = watchPrivatePaths(page);
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  await expect(page.getByRole('img', { name: 'sunrise.png' })).toBeVisible();
  await openShared(page);
  await expect(mediaTiles(page)).toHaveCount(1);
  expect(paths.size).toBe(3);
  await enrol(newDevice, createInviteOnServer('admin'));
  for (const path of paths) {
    const statusFor = (visitor: Page) =>
      visitor.evaluate(async (address) => (await fetch(address)).status, path);
    expect(await statusFor(page)).toBe(200);
    expect(await statusFor(newDevice)).toBe(404);
  }
  await expect(newDevice.getByText('There are no chats yet.')).toBeVisible();
});

function post(page: Page, path: string, content: object): Promise<number> {
  const input = { path, body: JSON.stringify(content) };
  return page.evaluate(async ({ path, body }) => {
    const headers = { 'content-type': 'application/json' };
    return (await fetch(path, { method: 'POST', headers, body })).status;
  }, input);
}

test('another user cannot send, react, mark as read or delete', async ({ page, newDevice }) => {
  await openDemo(page);
  await openDemo(newDevice);
  const chatId = await chatButton(page, 'Mira Demo').getAttribute('data-chat');
  const target = { author: 'demo-mira', sentAt: 1 };
  const requests = {
    messages: { address: 'demo-mira', text: 'Hi', quote: null, attachments: [] },
    reactions: { address: 'demo-mira', target, emoji: '👍', isRemoved: false },
    read: { address: 'demo-mira', until: 1, messages: [target] },
    identity: { address: 'demo-mira' },
    'remote-deletions': { address: 'demo-mira', sentAt: 1 }
  };
  for (const [action, body] of Object.entries(requests)) {
    expect(await post(newDevice, `/api/chats/${chatId}/${action}`, body)).toBe(404);
  }
});

test('removing the demo deletes everything', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Remove demo chats' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove demo chats' }).click();
  await expect(page.getByText('There are no chats yet.')).toBeVisible();
  await unlockAgain(page);
  await expect(page.getByText('There are no chats yet.')).toBeVisible();
});
