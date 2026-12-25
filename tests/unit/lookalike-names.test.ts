import { expect, test } from 'vitest';
import { mixesAlphabets } from '../../src/lib/server/accounts/lookalike-names.ts';

test.each(['\u0410dmin', 'R\u03bfbin', 'Анна Smith'])('%s mixes alphabets', (name) => {
  expect(mixesAlphabets(name)).toBe(true);
});

test.each(['Zoë 李', 'Анна', 'Αθηνά 2', "Seán O'Neill", 'さくら Smith', 'محمد', '42'])(
  '%s does not mix alphabets',
  (name) => {
    expect(mixesAlphabets(name)).toBe(false);
  }
);
