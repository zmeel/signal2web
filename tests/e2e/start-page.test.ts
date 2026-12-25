import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('states that the client is unofficial', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Signal2Web' })).toBeVisible();
  await expect(page.getByText('Unofficial client.')).toBeVisible();
});

test('starts without violating its own security policy', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(problems).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no detectable accessibility problems in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });
}
