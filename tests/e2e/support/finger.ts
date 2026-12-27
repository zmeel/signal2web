import type { Locator, Page } from '@playwright/test';

/** Moves over an element in small steps. A pause at the end keeps it from being a fast swipe. */
export async function swipe(
  page: Page,
  element: Locator,
  { by, pause = 0, whileTouching }: { by: number; pause?: number; whileTouching?: () => unknown }
): Promise<void> {
  const box = await element.boundingBox();
  if (!box) throw new Error('There is nothing to swipe');
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const session = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
  await touch('touchStart', [start]);
  for (let part = 1; part <= 8; part += 1) {
    await touch('touchMove', [{ x: start.x + (by * part) / 8, y: start.y }]);
  }
  await page.waitForTimeout(pause);
  await whileTouching?.();
  await touch('touchEnd', []);
  await session.detach();
}
