import { expect, test } from 'vitest';
import { claimsToBeMedia, detectMedia } from '../../src/lib/client/messages/media.ts';
import { demoFiles } from '../../src/lib/server/signal/demo-files.ts';

const bytes = (text: string) => new Uint8Array(Buffer.from(text, 'latin1'));

test.each([
  ['\xff\xd8\xff\xe0', 'image/jpeg'],
  ['GIF89a', 'image/gif'],
  ['RIFF\x01\x02\x03\x04WEBPVP8 ', 'image/webp'],
  ['RIFF\x01\x02\x03\x04WAVEfmt ', 'audio/wav'],
  ['\x00\x00\x00\x20ftypisom', 'video/mp4'],
  ['\x00\x00\x00\x20ftypM4A ', 'audio/mp4'],
  ['OggS', 'audio/ogg']
])('recognises %j as %s', (start, type) => {
  expect(detectMedia(bytes(start))?.type).toBe(type);
});

test('recognises the demo picture', () => {
  expect(detectMedia(demoFiles['sunrise.png'].create())?.type).toBe('image/png');
});

test.each(['<svg xmlns="http', '<!doctype html>', '%PDF-1.7', '', 'xGIF89a'])(
  'does not show a file that starts with %j',
  (start) => {
    expect(detectMedia(bytes(start))).toBeUndefined();
  }
);

test('does not offer to show a drawing that can contain scripts', () => {
  expect(claimsToBeMedia('image/svg+xml')).toBe(false);
  expect(claimsToBeMedia('image/png')).toBe(true);
});
