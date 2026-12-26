import type { Locator, Page } from '@playwright/test';
import {
  chatButton,
  message,
  messageField,
  openChat,
  openDemo,
  send,
  unlockAgain
} from './support/chats.ts';
import { expect, test } from './support/test.ts';

function checkbox(target: Locator): Locator {
  return target.getByRole('checkbox');
}

async function selectMessages(page: Page, ...texts: string[]): Promise<void> {
  await page.getByRole('button', { name: 'Select messages' }).click();
  for (const text of texts) await checkbox(message(page, text)).first().check();
  await expect(page.getByText(`${texts.length} selected`)).toBeVisible();
}

function selectionBar(page: Page, name: string) {
  const bar = page.getByRole('group', { name });
  return (button: string) => bar.getByRole('button', { name: button, exact: true });
}

test('archives messages and restores them', async ({ page, isMobile }) => {
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  await selectMessages(page, 'Chocolate is the important part.', 'I will bring extra.');
  await selectionBar(page, 'Selected messages')('Archive').click();
  await expect(message(page, 'I will bring extra.')).toHaveCount(0);
  if (isMobile) await page.goBack();
  await page.getByRole('button', { name: 'Open the archive' }).click();
  await page.getByRole('button', { name: 'Archived messages' }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(message(page, 'I will bring extra.')).toContainText('Weekend hikers');
  await selectMessages(page, 'I will bring extra.');
  await selectionBar(page, 'Selected messages')('Restore').click();
  await expect(page.getByRole('article')).toHaveCount(1);
  if (isMobile) await page.goBack();
  await page.getByRole('button', { name: 'Leave the archive' }).click();
  await openChat(page, 'Weekend hikers');
  await expect(message(page, 'I will bring extra.')).toBeVisible();
});

test('archives several chats at once and restores them', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Select chats' }).click();
  await chatButton(page, 'Book club').click();
  await chatButton(page, 'Mira Demo').click();
  await selectionBar(page, 'Selected chats')('Archive').click();
  await expect(chatButton(page, 'Book club')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open the archive' }).click();
  await expect(chatButton(page, 'Book club')).toBeVisible();
  await page.getByRole('button', { name: 'Select chats' }).click();
  await page.getByRole('button', { name: 'Select all shown' }).click();
  await selectionBar(page, 'Selected chats')('Restore').click();
  await expect(page.getByText('There are no archived chats.')).toBeVisible();
});

function titles(page: Page): Promise<string[]> {
  return page.getByRole('list', { name: 'Chats' }).locator('strong').allInnerTexts();
}

test('pins chats to the top, and keeps them there', async ({ page }) => {
  await openDemo(page);
  const before = await titles(page);
  expect(before.at(-1)).toBe('Book club');
  await page.getByRole('button', { name: 'Select chats' }).click();
  await chatButton(page, 'Book club').click();
  await selectionBar(page, 'Selected chats')('Pin').click();
  const pinned = ['Book club', ...before.slice(0, -1)];
  await expect.poll(() => titles(page)).toEqual(pinned);
  await expect(chatButton(page, 'Book club')).toContainText('pinned');
  // A new message elsewhere does not take its place.
  await page.getByRole('button', { name: 'Receive a demo message' }).click();
  await expect(chatButton(page, 'Mira Demo')).toContainText('This message just arrived.');
  expect((await titles(page))[0]).toBe('Book club');
  await unlockAgain(page);
  await expect.poll(async () => (await titles(page))[0]).toBe('Book club');
  await page.getByRole('button', { name: 'Select chats' }).click();
  await chatButton(page, 'Book club').click();
  await selectionBar(page, 'Selected chats')('Unpin').click();
  await expect.poll(async () => (await titles(page)).at(-1)).toBe('Book club');
});

test('pins an open chat without closing it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone, this is only possible in the list');
  await openDemo(page);
  await openChat(page, 'Book club');
  await page.getByRole('button', { name: 'Pin chat', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unpin chat' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Book club' })).toBeVisible();
  expect((await titles(page))[0]).toBe('Book club');
});

test('deletes chats only after confirming', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Select chats' }).click();
  await chatButton(page, 'Book club').click();
  const button = selectionBar(page, 'Selected chats');
  await button('Delete').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('This cannot be undone.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(chatButton(page, 'Book club')).toBeVisible();
  await button('Delete').click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(chatButton(page, 'Book club')).toHaveCount(0);
  await expect(chatButton(page, 'Mira Demo')).toBeVisible();
});

test('deletes a message here, and its attachment with it', async ({ page }) => {
  await openDemo(page);
  const loaded = page.waitForResponse(/\/api\/attachments\//);
  await openChat(page, 'Joost Demo');
  const address = (await loaded).url();
  const status = () => page.evaluate(async (url) => (await fetch(url)).status, address);
  expect(await status()).toBe(200);
  await selectMessages(page, 'Look at this view!');
  await selectionBar(page, 'Selected messages')('Delete…').click();
  const dialog = page.getByRole('dialog');
  // It was sent by somebody else.
  await expect(dialog.getByRole('button', { name: 'Delete for everyone' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Delete here' }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await status()).toBe(404);
});

test('deletes an own message for everyone and leaves a note', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Mira Demo');
  await send(page, 'Wrong person');
  await expect(message(page, 'automatic demo reply')).toBeVisible();
  await page.getByRole('button', { name: 'Select messages' }).click();
  await page.getByRole('checkbox', { name: 'Select You: Wrong person' }).check();
  await selectionBar(page, 'Selected messages')('Delete…').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete for everyone' }).click();
  await expect(message(page, 'Message deleted').first()).toBeVisible();
  // Not in the quote of the reply either.
  await expect(page.getByText('Wrong person')).toHaveCount(0);
});

test('a disappearing message disappears', async ({ page }) => {
  test.slow();
  await openDemo(page);
  await openChat(page, 'Ana Demo');
  await expect(page.getByText('Messages disappear after 1 minute')).toBeVisible();
  const target = message(page, 'This message disappears');
  await expect(target).toContainText('Disappears 1 minute after reading');
  await expect(target).toHaveCount(0, { timeout: 65_000 });
});

test('selects and deletes with the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  await expect(messageField(page)).toBeFocused();
  for (const key of ['ArrowUp', 'x', 'ArrowUp', 'x', 'Delete']) await page.keyboard.press(key);
  const dialog = page.getByRole('dialog', { name: 'Delete 2 messages?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete here' }).press('Enter');
  await expect(message(page, 'Chocolate is the important part.')).toHaveCount(0);
  await expect(messageField(page)).toBeFocused();
});
