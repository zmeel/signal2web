import { expect, test } from 'vitest';
import { neutralise, splitLinks } from '../../src/lib/client/messages/safe-text.ts';

test('removes characters that hide or reorder text, and keeps ordinary ones', () => {
  expect(neutralise('photo\u202egpj.exe')).toBe('photogpj.exe');
  expect(neutralise('a\u0000b\u0007c')).toBe('abc');
  expect(neutralise('line\n\ttab 👨‍👩‍👧 שלום')).toBe('line\n\ttab 👨‍👩‍👧 שלום');
});

test('recognises links and leaves the sentence around them alone', () => {
  expect(splitLinks('See https://example.com/a?b=1. Bye')).toEqual([
    { text: 'See ' },
    { text: 'https://example.com/a?b=1', link: 'https://example.com/a?b=1' },
    { text: '. Bye' }
  ]);
});

test.each([
  'javascript:alert(1)',
  'data:text/html,hello',
  // The second letter is Cyrillic.
  'https://e\u0445ample.com',
  'https://example.com@attacker.example/',
  'https://',
  'no link'
])('does not turn %j into a link', (text) => {
  expect(splitLinks(text)).toEqual([{ text }]);
});
