import { expect, test } from 'vitest';
import { messagesOf } from '../../src/lib/client/messages/conversation.svelte.ts';
import { MessageIndex } from '../../src/lib/client/messages/message-index.ts';
import type { Message } from '../../src/lib/client/messages/open-sealed.ts';

function message(messageId: string, text: string, changes: Partial<Message> = {}): Message {
  const state = { isEdited: false, isArchived: false, expiresIn: null };
  const base = {
    chatId: 'one',
    sentAt: Number(messageId),
    attachments: [],
    reactions: [],
    ...state
  };
  return { ...base, messageId, text, ...changes };
}

function indexOf(...messages: Message[]): MessageIndex {
  const index = new MessageIndex();
  for (const one of messages) index.remember(one);
  return index;
}

const ids = (messages: Message[]) => messages.map(({ messageId }) => messageId);

test('finds all words in any order, whatever the case or accents', () => {
  const index = indexOf(message('1', 'Zoë brings the tent'), message('2', 'The tent is wet'));
  expect(ids(index.find('TENT zoe'))).toEqual(['1']);
  expect(ids(index.find('tent'))).toEqual(['2', '1']);
  expect(index.find('  ')).toEqual([]);
});

test('finds attachments by name', () => {
  const file = { name: 'Invoice.pdf', contentType: 'application/pdf', size: 1 };
  expect(ids(indexOf(message('1', '', { attachments: [file] })).find('invoice'))).toEqual(['1']);
});

test('gives the messages of one chat back to a result', () => {
  const other = message('3', 'c', { chatId: 'two' });
  const target = message('2', 'b');
  const index = indexOf(message('1', 'a'), target, other, message('4', 'd'));
  expect(ids(index.backTo(target, messagesOf('one').includes))).toEqual(['4', '2']);
});
