import { expect, test } from 'vitest';
import { inviteStart, outgoingReaction, signIn } from '../../src/lib/server/http/schemas.ts';

const token = 'a'.repeat(43);

test.each(['', '   ', 'a'.repeat(41), 'Ali\u200bce', 'Ali\nce', 'Ali\u202ece'])(
  'rejects the name %j',
  (name) => {
    expect(inviteStart.safeParse({ token, name }).success).toBe(false);
  }
);

test('accepts names in any script', () => {
  expect(inviteStart.parse({ token, name: ' Zoë 李 ' }).name).toBe('Zoë 李');
});

test('turns look-alike letter variants into ordinary letters', () => {
  expect(inviteStart.parse({ token, name: 'Ａｄｍｉｎ' }).name).toBe('Admin');
});

test('drops passkey extension results, which could contain an unlock secret', () => {
  const response = { clientDataJSON: 'a', authenticatorData: 'b', signature: 'c' };
  const clientExtensionResults = { prf: { results: { first: 'secret' } } };
  const authentication = { id: 'x', rawId: 'x', type: 'public-key', response };
  const input = { authentication: { ...authentication, clientExtensionResults } };
  expect(JSON.stringify(signIn.parse(input))).not.toContain('secret');
});

test.each([
  ['👍', true],
  ['👨‍👩‍👧', true],
  ['👍👍', false],
  ['a', false],
  ['', false]
])('a reaction with %j is accepted: %j', (emoji, isAccepted) => {
  const target = { author: null, sentAt: 1 };
  const result = outgoingReaction.safeParse({ address: 'mira', target, emoji, isRemoved: false });
  expect(result.success).toBe(isAccepted);
});
