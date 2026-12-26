import { expect, type Locator, type Page } from '@playwright/test';
import { enrol } from './accounts.ts';
import { createInviteOnServer } from './server.ts';

/** Signs up a new user and gives them the demo chats. */
export async function openDemo(page: Page): Promise<void> {
  await enrol(page, createInviteOnServer('admin'));
  await page.getByRole('button', { name: 'Add demo chats' }).click();
  await expect(chatButton(page, 'Weekend hikers')).toBeVisible();
}

export async function unlockAgain(page: Page): Promise<void> {
  await page.reload();
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
}

export function chatButton(page: Page, title: string): Locator {
  const chats = page.getByRole('list', { name: 'Chats' });
  return chats.getByRole('button').filter({ has: page.locator('strong', { hasText: title }) });
}

export async function openChat(page: Page, title: string): Promise<void> {
  await chatButton(page, title).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

export function message(page: Page, text: string | RegExp): Locator {
  return page.getByRole('article').filter({ hasText: text });
}

export function messageField(page: Page): Locator {
  return page.getByRole('textbox', { name: /^Message to/ });
}

export async function send(page: Page, text: string): Promise<void> {
  await messageField(page).fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
}

export async function openShared(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Media, files and links' }).click();
  await expect(page.getByRole('heading', { name: 'Media, files and links' })).toBeVisible();
}

export function mediaTiles(page: Page): Locator {
  return page.getByRole('button', { name: /^(Picture|Video) from/ });
}

/** A touch screen shows the buttons of a message after a tap on it. */
export async function act(target: Locator, action: 'Reply' | 'React' | 'Select'): Promise<void> {
  const button = target.getByRole('button', { name: action });
  await target.locator('.message-text').last().click();
  await button.click();
}
