import { isDeepStrictEqual } from 'node:util';
import { expect, type Page } from '@playwright/test';

type Point = readonly [x: number, y: number];
type Colour = readonly [red: number, green: number, blue: number];

/** Every visible text, with some points that it covers. Runs in the page. */
function findTexts() {
  // Not at the very edge, where there are no letters.
  const steps = [0.1, 0.3, 0.5, 0.7, 0.9];
  const texts: Node[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode())
    if (walker.currentNode.nodeValue?.trim()) texts.push(walker.currentNode);
  return texts.flatMap((node) => {
    const parent = node.parentElement;
    if (!parent || parent.closest(':disabled, .visually-hidden')) return [];
    const range = document.createRange();
    range.selectNode(node);
    const { x, y, width, height } = range.getBoundingClientRect();
    const points = steps
      .flatMap((across) => steps.map((down): Point => [x + width * across, y + height * down]))
      // Not where something lies over the text.
      .filter(([left, top]) => document.elementFromPoint(left, top) === parent);
    const { color } = getComputedStyle(parent);
    return points.length > 0 ? [{ text: node.nodeValue?.trim(), color, points }] : [];
  });
}

/** Runs in the page. Loading a picture from an address is not allowed there, but this is. */
async function readPixels({ png, points }: { png: string; points: Point[] }): Promise<Colour[]> {
  const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes]));
  const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
  context?.drawImage(image, 0, 0);
  return points.map(([x, y]) => {
    const [red = 0, green = 0, blue = 0] =
      context?.getImageData(Math.floor(x), Math.floor(y), 1, 1).data ?? [];
    return [red, green, blue];
  });
}

/** Runs in the page. */
function setTextVisible(isVisible: boolean): void {
  const style = new CSSStyleSheet();
  style.replaceSync('* { color: transparent !important; transition: none !important }');
  document.adoptedStyleSheets = isVisible ? [] : [style];
}

function brightness(colour: Colour): number {
  const [red, green, blue] = colour.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: Colour, other: Colour): number {
  const [dark = 0, light = 0] = [brightness(one), brightness(other)].toSorted((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

/** Something that loads late can move the rest, and then the picture shows other places. */
async function takePicture(page: Page) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const texts = await page.evaluate(findTexts);
    await page.evaluate(setTextVisible, false);
    const png = (await page.screenshot({ scale: 'css' })).toString('base64');
    await page.evaluate(setTextVisible, true);
    if (isDeepStrictEqual(texts, await page.evaluate(findTexts))) return { texts, png };
  }
  throw new Error('The page keeps moving');
}

/**
 * Compares each text with what is really behind it. The usual check cannot do that when
 * something see-through lies over a coloured background.
 */
export async function expectReadable(page: Page): Promise<void> {
  const { texts, png } = await takePicture(page);
  expect(texts.length).toBeGreaterThan(0);
  const behind = await page.evaluate(readPixels, { png, points: texts.flatMap((t) => t.points) });
  const unreadable = texts.flatMap(({ text, color, points }) => {
    const [red = 0, green = 0, blue = 0] = color.match(/[\d.]+/g)?.map(Number) ?? [];
    const colours = behind.splice(0, points.length);
    const lowest = Math.min(...colours.map((one) => contrast([red, green, blue], one)));
    return lowest < 4.5 ? [`${text?.slice(0, 40)}: ${lowest.toFixed(2)} (${color})`] : [];
  });
  expect(unreadable).toEqual([]);
}
