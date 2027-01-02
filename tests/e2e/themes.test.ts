import type { Page } from '@playwright/test';
import { themes } from '../../src/lib/shared/theme.ts';
import { expectAccessible } from './support/accessible.ts';
import { message, openChat, openDemo, send } from './support/chats.ts';
import { expectReadable } from './support/readable.ts';
import { expect, test } from './support/test.ts';

for (const [name, colour] of [
  ['Terminal, green', 'rgb(77, 255, 136)'],
  ['Terminal, amber', 'rgb(255, 176, 0)'],
  ['Terminal, white', 'rgb(232, 238, 238)'],
  ['Blue home computer', 'rgb(211, 204, 255)'],
  ['Field guide', 'rgb(17, 17, 14)'],
  ['Field glass', 'rgb(17, 17, 14)'],
  ['Liquid Glass', 'rgb(15, 27, 42)']
] as const) {
  test(`the style "${name}" is remembered and readable`, async ({ page }) => {
    await openDemo(page);
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByLabel('Style on this device').selectOption(name);
    await expect(page.locator('body')).toHaveCSS('color', colour);
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Chats' }).click();
    await openChat(page, 'Weekend hikers');
    await expect(message(page, 'I will bring extra.').first()).toBeVisible();
    await expectAccessible(page);
    // The check above ends with the dark colours of the device.
    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload();
    await expect(page.locator('body')).toHaveCSS('color', colour);
  });
}

/** Every device has its own font, so this tries a wider one too. Runs in the page. */
function showLinksIn({ theme, spacing }: { theme: string; spacing: string }): void {
  document.documentElement.dataset['theme'] = theme;
  document.documentElement.style.letterSpacing = spacing;
}

test('the links at the top fit on a small phone in every style', async ({ page }) => {
  await openDemo(page);
  const looks = themes.flatMap((theme) => ['0', '0.08em'].map((spacing) => ({ theme, spacing })));
  for (const look of looks) {
    await page.evaluate(showLinksIn, look);
    for (const width of [360, 375, 412]) {
      await page.setViewportSize({ width, height: 700 });
      const button = await page.getByRole('button', { name: 'Sign out' }).boundingBox();
      const links = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
      expect((links?.x ?? 0) + (links?.width ?? 0), look.theme).toBeLessThanOrEqual(width);
      expect((button?.x ?? 0) + (button?.width ?? 0), look.theme).toBeLessThanOrEqual(width);
    }
  }
});

test('the fonts of the style "Field guide" are allowed and load', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  await page.evaluate(() => (document.documentElement.dataset['theme'] = 'field-guide'));
  const loaded = () =>
    page.evaluate(() => {
      const fonts = [...document.fonts].filter(({ status }) => status === 'loaded');
      return fonts.map(({ family }) => family.replaceAll('"', ''));
    });
  await expect.poll(loaded).toEqual(expect.arrayContaining(['Bricolage Grotesque', 'Newsreader']));
});

type GlassLook = readonly [theme: 'liquid-glass' | 'field-glass', colorScheme: 'light' | 'dark'];

const glassLooks: GlassLook[] = [
  ['liquid-glass', 'light'],
  ['liquid-glass', 'dark'],
  ['field-glass', 'light'],
  ['field-glass', 'dark']
];

async function openGlass(page: Page, [theme, colorScheme]: GlassLook): Promise<void> {
  await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
  await openDemo(page);
  await page.evaluate((name) => (document.documentElement.dataset['theme'] = name), theme);
}

for (const [theme, colour] of [
  ['liquid-glass', 'rgb(247, 250, 253)'],
  ['field-glass', 'rgb(255, 255, 255)']
] as const) {
  test(`${theme} has solid panes for who wants more contrast`, async ({ page }) => {
    await openGlass(page, [theme, 'light']);
    const list = page.locator('.sidebar');
    await expect(list).not.toHaveCSS('background-color', colour);
    await page.emulateMedia({ contrast: 'more' });
    await expect(list).toHaveCSS('background-color', colour);
  });
}

for (const look of glassLooks) {
  test(`messages under glass leave it readable in ${look.join(', ')}`, async ({ page }) => {
    await openGlass(page, look);
    await expectReadable(page);
    await openChat(page, 'Weekend hikers');
    await send(page, 'I will take the early train, and wait at the kiosk. '.repeat(12).trim());
    await expect(message(page, 'automatic demo reply').first()).toBeVisible();
    for (const distance of [0, -60, -120, -180, -240]) {
      await page.getByTestId('messages').evaluate((feed, top) => feed.scrollTo(0, top), distance);
      await expectReadable(page);
    }
  });

  test(`other text on glass is readable in ${look.join(', ')}`, async ({ page, isMobile }) => {
    await openGlass(page, look);
    await openChat(page, 'Weekend hikers');
    await page.getByRole('button', { name: 'Select messages' }).click();
    await page.getByRole('checkbox').last().check();
    await expectReadable(page);
    await page.getByRole('button', { name: 'Delete…' }).click();
    await expectReadable(page);
    await page.keyboard.press('Escape');
    if (isMobile) await page.goBack();
    for (const name of ['Settings', 'Users']) {
      await page.getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expectReadable(page);
    }
  });
}
