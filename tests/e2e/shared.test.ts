import type { Locator, Page } from '@playwright/test';
import { expectAccessible } from './support/accessible.ts';
import {
  chatButton,
  mediaTiles,
  message,
  messageField,
  openChat,
  openDemo,
  openShared
} from './support/chats.ts';
import { swipe } from './support/finger.ts';
import { expect, test } from './support/test.ts';

function kind(page: Page, name: 'Media' | 'Files' | 'Links') {
  const choice = page.getByRole('group', { name: 'What to show' });
  return choice.getByRole('button', { name });
}

test('collects the pictures, files and links of a chat', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  await openShared(page);
  await expect(mediaTiles(page)).toHaveCount(1);
  const picture = mediaTiles(page).locator('img');
  await expect(picture).toHaveJSProperty('complete', true);
  expect(await picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
    0
  );
  await expectAccessible(page);
  await kind(page, 'Links').click();
  const link = page.getByRole('link', { name: 'https://example.com/sunrise' });
  await expect(link).toHaveAttribute('rel', /noreferrer/);
  await expectAccessible(page);
  await kind(page, 'Files').click();
  await expect(page.getByText('There are no files in this chat.')).toBeVisible();
});

test('a file can be saved, and shown at its place in the chat', async ({ page, isMobile }) => {
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  await openShared(page);
  await kind(page, 'Files').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save packing-list.txt' }).click();
  expect((await download).suggestedFilename()).toBe('packing-list.txt');
  await page.getByRole('button', { name: 'Show in chat' }).click();
  await expect(message(page, 'Here is the packing list.').first()).toBeFocused();
  // One step back still leads to the list, and not to the files.
  if (isMobile) await page.getByRole('button', { name: 'Back to chats' }).click();
  else await page.goBack();
  await expect(chatButton(page, 'Mira Demo')).toBeVisible();
  await expect(page.getByRole('feed')).toHaveCount(0);
});

async function sendPicture(page: Page, name: string): Promise<void> {
  const buffer = await page.screenshot({ clip: { x: 0, y: 0, width: 20, height: 20 } });
  await page.locator('input[type=file]').setInputFiles([{ name, mimeType: 'image/png', buffer }]);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('img', { name })).toBeVisible();
}

test('looks through pictures with the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  await sendPicture(page, 'newer.png');
  await openShared(page);
  await expect(mediaTiles(page)).toHaveCount(2);
  await mediaTiles(page).first().focus();
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog');
  await expect(viewer.getByRole('img', { name: 'newer.png' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByRole('img', { name: 'sunrise.png' })).toBeVisible();
  await expect(viewer).toContainText('2 of 2');
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await page.getByRole('button', { name: 'Back to the chat' }).click();
  await expect(messageField(page)).toBeFocused();
});

/** Notices every moment without a picture, however short. */
async function watchForGaps(frames: Locator): Promise<void> {
  await frames.evaluate((frame) => {
    new MutationObserver(() => {
      if (!frame.querySelector('img')) frame.dataset['wasEmpty'] = 'yes';
    }).observe(frame, { childList: true });
  });
}

/** Opens two pictures, of which the newest is on the screen. */
async function openTwoPictures(page: Page): Promise<Locator> {
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  await sendPicture(page, 'newer.png');
  await openShared(page);
  await expect(mediaTiles(page).locator('img')).toHaveCount(2);
  await mediaTiles(page).first().click();
  const viewer = page.getByRole('dialog');
  await expect(viewer.getByRole('img', { name: 'newer.png' })).toBeVisible();
  return viewer;
}

test('going to another picture moves nothing, and does not fetch it again', async ({ page }) => {
  const viewer = await openTwoPictures(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const next = viewer.getByRole('button', { name: 'Next' });
  const fixed = [viewer, next, viewer.locator('.stage')];
  const places = () => Promise.all(fixed.map((element) => element.boundingBox()));
  const before = await places();
  await watchForGaps(viewer.locator('.frame'));
  await next.click();
  await expect(viewer.getByRole('img', { name: 'sunrise.png' })).toBeVisible();
  await expect(viewer.getByRole('img', { name: 'newer.png' })).toHaveCount(0);
  await expect(viewer.locator('.frame')).not.toHaveAttribute('data-was-empty');
  expect(await places()).toEqual(before);
  expect(requests.filter((address) => address.includes('/api/attachments/'))).toEqual([]);
});

test('a finger moves on to the next picture and back', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Needs a touch screen');
  const viewer = await openTwoPictures(page);
  const stage = viewer.locator('.stage');
  const [newer, older] = [viewer.locator('.frame img'), viewer.locator('.side.next img')];
  // Both are visible while the finger is on the screen.
  const whileTouching = async () => {
    await expect(older).toBeInViewport();
    await expect(newer).toBeInViewport();
  };
  await swipe(page, stage, { by: -150, whileTouching });
  await expect(viewer).toContainText('2 of 2');
  await expect(viewer.locator('.frame img')).toHaveAttribute('alt', 'sunrise.png');
  await expect(viewer.locator('.side')).toHaveCount(0);
  // There is nothing after the last one.
  await swipe(page, stage, { by: -150 });
  await expect(viewer.locator('.side')).toHaveCount(0);
  await expect(viewer).toContainText('2 of 2');
  await swipe(page, stage, { by: 150 });
  await expect(viewer).toContainText('1 of 2');
});

test('a small movement of a finger goes nowhere', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Needs a touch screen');
  const viewer = await openTwoPictures(page);
  const picture = viewer.locator('.frame img');
  const before = await picture.boundingBox();
  await swipe(page, viewer.locator('.stage'), { by: -40, pause: 300 });
  await expect(viewer.locator('.side')).toHaveCount(0);
  expect(await picture.boundingBox()).toEqual(before);
  await expect(viewer).toContainText('1 of 2');
});

test('says so when a picture cannot be loaded, and tries again', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  await page.route('**/api/attachments/*', (route) => route.abort());
  await openShared(page);
  await mediaTiles(page).first().click();
  const viewer = page.getByRole('dialog');
  await expect(viewer.getByText('This picture could not be loaded.')).toBeVisible();
  await page.unroute('**/api/attachments/*');
  await viewer.getByRole('button', { name: 'Close' }).click();
  await mediaTiles(page).first().click();
  await expect(viewer.getByRole('img', { name: 'sunrise.png' })).toBeVisible();
});

test('another chat can be opened from the page with media', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone does not show the list next to it');
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  await openShared(page);
  await openChat(page, 'Mira Demo');
  await expect(message(page, 'Yes, it was in the attic.').first()).toBeVisible();
  await page.goBack();
  await expect(page.getByText('Choose a chat to read it.')).toBeVisible();
});
