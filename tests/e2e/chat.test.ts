import { chatButton, message, messageField, openChat, openDemo, send } from './support/chats.ts';
import { expect, test } from './support/test.ts';

test('sends a message and shows the answer', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Mira Demo');
  await send(page, 'See you at https://example.com/hut');
  const own = message(page, 'See you at').first();
  await expect(own.getByRole('link')).toHaveAttribute('href', 'https://example.com/hut');
  await expect(own.getByRole('button', { name: '👍 Mira Demo' })).toBeVisible();
  await expect(message(page, 'automatic demo reply')).toBeVisible();
  await expect(messageField(page)).toHaveValue('');
});

test('replies to a message, and leads back to the original', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  const original = message(page, 'I will bring extra.');
  await original.getByRole('button', { name: 'Reply' }).click();
  await send(page, 'Thank you!');
  const reply = message(page, 'Thank you!').first();
  const quote = reply.getByRole('button', { name: /Ana Demo.*I will bring extra/ });
  await quote.click();
  await expect(original.first()).toBeFocused();
});

for (const [kind, text] of [
  ['sentences', 'We start with soup, then the main course, and after that dessert. '.repeat(8)],
  ['a word without spaces', 'abcdefghij'.repeat(40)]
]) {
  test(`a quote with long ${kind} stays inside its bubble`, async ({ page }) => {
    await openDemo(page);
    await openChat(page, 'Weekend hikers');
    await send(page, text?.trim() ?? '');
    await message(page, text?.slice(0, 40) ?? '')
      .getByRole('button', { name: 'Reply' })
      .click();
    await send(page, 'Sounds good!');
    const reply = message(page, 'Sounds good!');
    const quote = await reply.locator('.quote').boundingBox();
    const bubble = await reply.locator('.bubble').boundingBox();
    if (!quote || !bubble) throw new Error('Nothing to measure');
    expect(quote.x).toBeGreaterThan(bubble.x);
    expect(quote.x + quote.width).toBeLessThan(bubble.x + bubble.width);
    expect(quote.height).toBeLessThan(130);
  });
}

test('adds and removes a reaction', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  const target = message(page, 'I will bring extra.');
  await target.getByRole('button', { name: 'React' }).click();
  await target.getByRole('button', { name: 'Celebration' }).click();
  const reaction = target.getByRole('button', { name: '🎉 You' });
  await expect(reaction).toBeVisible();
  await reaction.click();
  await expect(reaction).toBeHidden();
});

test('sends files, and shows only pictures inside the page', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Joost Demo');
  const picture = page.getByRole('img', { name: 'sunrise.png' });
  await expect(picture).toBeVisible();
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 20, height: 20 } });
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'real.png', mimeType: 'image/png', buffer: png },
    // Claims to be a picture that is safe to show.
    { name: 'fake.png', mimeType: 'image/png', buffer: svg }
  ]);
  await expect(page.getByRole('list', { name: 'Files to send' })).toContainText('fake.png');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('img', { name: 'real.png' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save fake.png' })).toBeEnabled();
  await expect(page.getByRole('img', { name: 'fake.png' })).toHaveCount(0);
});

test('searches all messages and opens the place of a result', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('searchbox').fill('TRAIN chapter 1');
  await expect(page.getByText(/\d+ messages found/)).toBeVisible();
  const results = page.getByRole('list', { name: 'Found messages' });
  await results.getByRole('button').last().click();
  await expect(message(page, 'I finished chapter 1 on the train.')).toBeInViewport();
});

test('loads older messages while scrolling up', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Book club');
  await expect(message(page, 'quote from chapter 40?')).toBeInViewport();
  await expect(message(page, 'I finished chapter 1 on the train.')).toHaveCount(0);
  const scroller = page.getByTestId('messages');
  await expect(async () => {
    await scroller.evaluate((element) => element.scrollTo(0, -element.scrollHeight));
    await expect(message(page, 'I finished chapter 1 on the train.')).toBeVisible({ timeout: 300 });
  }).toPass();
});

test('counts unread messages until the chat is opened', async ({ page, isMobile }) => {
  await openDemo(page);
  await expect(chatButton(page, 'Weekend hikers')).toContainText('unread');
  await openChat(page, 'Weekend hikers');
  // Only messages that were on the screen count as read.
  await expect(page.getByRole('article').first()).toBeVisible();
  if (isMobile) await page.goBack();
  await expect(chatButton(page, 'Weekend hikers')).not.toContainText('unread');
});

test('keeps an unfinished message while another chat is open', async ({ page, isMobile }) => {
  await openDemo(page);
  await openChat(page, 'Mira Demo');
  await messageField(page).fill('Not finished');
  if (isMobile) await page.goBack();
  await openChat(page, 'Joost Demo');
  await expect(messageField(page)).toHaveValue('');
  if (isMobile) await page.goBack();
  await openChat(page, 'Mira Demo');
  await expect(messageField(page)).toHaveValue('Not finished');
});

test('keeps the text when sending fails', async ({ page }) => {
  await openDemo(page);
  await openChat(page, 'Mira Demo');
  const refusal = { status: 502, json: { code: 'send_failed' } };
  await page.route('**/messages', (route) => route.fulfill(refusal), { times: 1 });
  await send(page, 'Important');
  await expect(page.getByText('Signal did not accept this.')).toBeVisible();
  await expect(messageField(page)).toHaveValue('Important');
});

test('recovers when the connection comes back', async ({ page, context }) => {
  await openDemo(page);
  // Ends the open connection for live updates, as a restart of the server would.
  await page.route('/api/events', (route) => route.fulfill({ status: 502 }));
  await context.setOffline(true);
  await page.reload().catch(() => undefined);
  await context.setOffline(false);
  await page.goto('/');
  await page.getByRole('button', { name: 'Unlock with passkey' }).click();
  await expect(page.getByText('No connection. Trying again…')).toBeVisible();
  await page.unroute('/api/events');
  await expect(page.getByText('No connection. Trying again…')).toBeHidden({ timeout: 15_000 });
});

test('leaves the chats when the session is ended elsewhere', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => fetch('/api/account/logout', { method: 'POST' }));
  await expect(page).toHaveURL(/login/, { timeout: 30_000 });
});

test('the whole chat works with the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openDemo(page);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('hikers');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(messageField(page)).toBeFocused();
  for (const key of ['ArrowUp', 'ArrowUp']) await page.keyboard.press(key);
  const target = message(page, 'Chocolate is the important part.');
  await expect(target).toBeFocused();
  await page.keyboard.press('e');
  await page.keyboard.press('Enter');
  await expect(target).toContainText('👍');
  await expect(target).toBeFocused();
  await page.keyboard.press('r');
  await page.keyboard.type('Very true');
  await page.keyboard.press('Enter');
  await expect(message(page, 'Very true').first()).toContainText('Chocolate');
});

test('shortcuts lead to the next chat and to an overview', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openDemo(page);
  await openChat(page, 'Weekend hikers');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByRole('heading', { name: 'Joost Demo' })).toBeVisible();
  await page.keyboard.press('Control+/');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
});

test('remembers the chosen colours', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Colours on this device').selectOption('dark');
  await page.reload();
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  expect(await scheme()).toBe('dark');
  await expect(page.getByLabel('Colours on this device')).toHaveValue('dark');
});
