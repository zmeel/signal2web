import type { Page } from '@playwright/test';
import { expectAccessible } from './support/accessible.ts';
import { chatButton, message, openChat, openDemo } from './support/chats.ts';
import { expect, test } from './support/test.ts';

/** Whether the picture is really there, and not only its place. */
function widthOf(page: Page, title: string): Promise<number> {
  const picture = chatButton(page, title).locator('.avatar img');
  return picture.evaluate((image: HTMLImageElement) => image.naturalWidth);
}

test('shows photos of contacts and groups, and initials without one', async ({ page }) => {
  await openDemo(page);
  for (const title of ['Mira Demo', 'Joost Demo', 'Weekend hikers']) {
    await expect.poll(() => widthOf(page, title)).toBeGreaterThan(0);
  }
  await expect(chatButton(page, 'Ana Demo').locator('.avatar')).toHaveText('AD');
  await openChat(page, 'Weekend hikers');
  const top = page.getByRole('region', { name: 'Weekend hikers' }).locator('header');
  await expect(top.locator('.avatar img')).toBeVisible();
  const ofMira = message(page, 'Chocolate is the important part.').locator('.avatar');
  await expect(ofMira.locator('img')).toBeVisible();
  const ofAna = message(page, 'Agreed. I will bring extra.').locator('.avatar');
  await expect(ofAna).toHaveText('AD');
  await expectAccessible(page);
});

test('the server sends a photo only sealed', async ({ page }) => {
  await openDemo(page);
  const answer = await page.evaluate(async () => {
    const headers = { 'content-type': 'application/json' };
    const body = JSON.stringify({ address: 'demo-mira' });
    const response = await fetch('/api/photos', { method: 'POST', headers, body });
    return { type: response.headers.get('content-type'), text: await response.text() };
  });
  expect(answer.type).toBe('application/octet-stream');
  expect(answer.text.length).toBeGreaterThan(100);
  expect(answer.text).not.toMatch(/PNG|demo-mira|iVBOR/);
});
