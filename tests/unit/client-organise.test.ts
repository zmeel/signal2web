import { expect, test } from 'vitest';
import { formatDuration } from '../../src/lib/client/dates.ts';
import { MessageIndex } from '../../src/lib/client/messages/message-index.ts';
import { canDeleteForEveryone } from '../../src/lib/client/messages/organise.ts';
import type { Message } from '../../src/lib/client/messages/open-sealed.ts';

function message(changes: Partial<Message> = {}): Message {
  const place = {
    chatId: 'chat',
    messageId: 'id',
    isEdited: false,
    receipts: null,
    isArchived: false,
    expiresIn: null
  };
  return { ...place, text: 'Hi', sentAt: Date.now(), attachments: [], reactions: [], ...changes };
}

test.each([
  [5, '5 seconds'],
  [60, '1 minute'],
  [5400, '90 minutes'],
  [28_800, '8 hours'],
  [604_800, '1 week'],
  [2_419_200, '4 weeks']
])('describes a timer of %i seconds as %s', (seconds, text) => {
  expect(formatDuration(seconds)).toBe(text);
});

test('offers to delete for everyone only where Signal allows it', () => {
  const author = { address: 'mira', name: 'Mira' };
  expect(canDeleteForEveryone(message())).toBe(true);
  expect(canDeleteForEveryone(message({ author }))).toBe(false);
  expect(canDeleteForEveryone(message({ isDeleted: true }))).toBe(false);
  expect(canDeleteForEveryone(message({ sentAt: Date.now() - 86_400_000 }))).toBe(false);
});

test('a deleted message can no longer be found', () => {
  const index = new MessageIndex();
  index.remember(message());
  index.forget(({ chatId }) => chatId === 'other');
  expect(index.find('hi')).toHaveLength(1);
  index.forget(({ chatId }) => chatId === 'chat');
  expect(index.find('hi')).toEqual([]);
});
