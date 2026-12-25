import { expectAccessible } from './support/accessible.ts';
import { message, openChat, openDemo } from './support/chats.ts';
import { expect, test } from './support/test.ts';

for (const [name, colour] of [
  ['Terminal, green', 'rgb(77, 255, 136)'],
  ['Terminal, amber', 'rgb(255, 176, 0)']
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
    await page.reload();
    await expect(page.locator('body')).toHaveCSS('color', colour);
  });
}
