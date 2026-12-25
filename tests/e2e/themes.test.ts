import { expectAccessible } from './support/accessible.ts';
import { message, openChat, openDemo } from './support/chats.ts';
import { expect, test } from './support/test.ts';

for (const [name, colour] of [
  ['Terminal, green', 'rgb(77, 255, 136)'],
  ['Terminal, amber', 'rgb(255, 176, 0)'],
  ['Terminal, white', 'rgb(232, 238, 238)'],
  ['Blue home computer', 'rgb(211, 204, 255)'],
  ['Field guide', 'rgb(17, 17, 14)']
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
