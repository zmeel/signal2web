import { expectAccessible } from './support/accessible.ts';
import { enrol } from './support/accounts.ts';
import { message, openChat, openDemo, send } from './support/chats.ts';
import { createInviteOnServer } from './support/server.ts';
import { expect, test } from './support/test.ts';

test('a message shows when it is delivered and read', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  await send(page, 'Is the cabin still free?');
  const sent = message(page, 'Is the cabin still free?').first();
  await expect(sent.getByRole('button', { name: 'Delivered' })).toBeVisible();
  await expect(sent.getByRole('button', { name: 'Read' })).toBeVisible();
  await expect(message(page, 'Look at this view!')).not.toContainText(/Sent|Delivered|Read/);
});

test('shows who of a group read a message', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  await send(page, 'Who brings a map?');
  const mark = message(page, 'Who brings a map?').getByRole('button', { name: 'Read by 2 of 3' });
  await mark.click();
  const dialog = page.getByRole('dialog', { name: 'Who got this message' });
  await expect(dialog.getByRole('region', { name: 'Read' })).toContainText('Mira Demo');
  await expect(dialog.getByRole('region', { name: 'Delivered' })).toContainText('Ana Demo');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(mark).toBeFocused();
});

async function fetchText(path: string) {
  const response = await fetch(path);
  return { status: response.status, text: await response.text() };
}

test('only the user can see who read a message', async ({ page, newDevice }) => {
  await openDemo(page);
  await openChat(page, 'Mira Demo');
  const request = page.waitForRequest(/\/api\/messages\/.*\/receipts$/);
  await message(page, 'Yes, it was in the attic.').getByRole('button', { name: 'Read' }).click();
  const { pathname } = new URL((await request).url());
  const own = await page.evaluate(fetchText, pathname);
  expect(own).toMatchObject({ status: 200, text: expect.stringMatching(/"receipts":\[".{50}/) });
  expect(own.text).not.toContain('Demo');
  await enrol(newDevice, createInviteOnServer('admin'));
  expect(await newDevice.evaluate(fetchText, pathname)).toMatchObject({ status: 404 });
});
