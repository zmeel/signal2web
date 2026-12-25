import { expect, test as base, type Page } from '@playwright/test';
import { pretendToBeNewVisitor } from './authenticator.ts';

/** Every test also fails on a security policy violation or a script error. */
export const test = base.extend<{ watchedPage: undefined; newDevice: Page }>({
  /** A second browser that shares nothing with the first. */
  newDevice: async ({ browser }, use) => {
    const context = await browser.newContext();
    await pretendToBeNewVisitor(context);
    await use(await context.newPage());
    await context.close();
  },
  watchedPage: [
    async ({ page, context }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => {
        if (/Content Security Policy|Trusted/i.test(message.text())) problems.push(message.text());
      });
      await pretendToBeNewVisitor(context);
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true }
  ]
});

export { expect };
