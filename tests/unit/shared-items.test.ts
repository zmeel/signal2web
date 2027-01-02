import { expect, test } from 'vitest';
import { Conversation, messagesOf } from '../../src/lib/client/messages/conversation.svelte.ts';
import {
  positionOf,
  type Direction,
  type Mailbox
} from '../../src/lib/client/messages/mailbox.svelte.ts';
import type { Message } from '../../src/lib/client/messages/open-sealed.ts';
import { SharedItems } from '../../src/lib/client/messages/shared-items.svelte.ts';
import type { AttachmentContent } from '../../src/lib/shared/messages.ts';

function message(number: number, changes: Partial<Message> = {}): Message {
  const state = {
    isEdited: false,
    isArchived: false,
    expiresIn: null,
    reactions: [],
    receipts: null
  };
  const content = { chatId: 'chat', messageId: `id-${number}`, text: '', attachments: [] };
  return { ...content, ...state, sentAt: number, ...changes };
}

function file(contentType: string, stored = true): AttachmentContent {
  const place = stored ? { stored: { id: 'id', key: 'key' } } : { missing: 'too_large' as const };
  return { name: 'file', contentType, size: 1, ...place };
}

/** Answers like the server, two messages at a time. */
function mailboxWith(all: Message[]): Mailbox {
  const loadPage = async (_: string, position: string | null, direction: Direction = 'before') => {
    const sentAt = position ? Number(position.split('.')[0]) : Infinity;
    const isBefore = direction === 'before';
    const rest = all.filter((one) => (isBefore ? one.sentAt < sentAt : one.sentAt > sentAt));
    rest.sort((a, b) => (isBefore ? b.sentAt - a.sentAt : a.sentAt - b.sentAt));
    const messages = rest.slice(0, 2);
    const last = messages.at(-1);
    return { messages, next: last && rest.length > 2 ? positionOf(last) : null };
  };
  return { loadPage } as unknown as Mailbox;
}

const numbers = (items: readonly { message: Message }[]) => items.map((one) => one.message.sentAt);

test('sorts out pictures, files and links, newest first', async () => {
  const link = 'https://example.com/a';
  const messages = [
    message(1, { attachments: [file('image/jpeg'), file('application/pdf')] }),
    message(2, { text: `${link} and again ${link}, not javascript:alert(1)` }),
    message(3, { attachments: [file('video/mp4'), file('image/png', false)] }),
    message(4, { attachments: [file('audio/aac'), file('image/svg+xml')] }),
    message(5, { text: 'Nothing to see' })
  ];
  const shared = new SharedItems(mailboxWith(messages), 'chat');
  await shared.load();
  expect(numbers(shared.media)).toEqual([3, 1]);
  expect(numbers(shared.files)).toEqual([4, 4, 1]);
  expect(shared.links.map(({ address }) => address)).toEqual([link]);
  expect(shared).toMatchObject({ isComplete: true, checked: 5 });
});

test('follows what happens in the chat, and only there', async () => {
  const attachments = [file('image/png')];
  const shared = new SharedItems(mailboxWith([message(1, { attachments })]), 'chat');
  await shared.load();
  shared.onMessage(message(3, { attachments }));
  shared.onMessage(message(2, { attachments, chatId: 'other' }));
  expect(numbers(shared.media)).toEqual([3, 1]);
  shared.onMessage(message(3, { attachments, isArchived: true }));
  expect(numbers(shared.media)).toEqual([1]);
  // Deleted for everyone, which leaves an empty message.
  shared.onMessage(message(1));
  expect(shared.media).toEqual([]);
});

test('what was deleted during an interruption is gone afterwards', async () => {
  const attachments = [file('image/png')];
  const stored = [1, 2, 3].map((number) => message(number, { attachments }));
  const shared = new SharedItems(mailboxWith(stored), 'chat');
  await shared.load();
  stored.splice(1, 1);
  await shared.onReconnect();
  expect(numbers(shared.media)).toEqual([3, 1]);
});

test('a conversation can start at an old message and go on in both directions', async () => {
  const all = Array.from({ length: 9 }, (_, index) => message(index + 1));
  const conversation = new Conversation(mailboxWith(all), messagesOf('chat'));
  const shown = () => conversation.messages.map(({ sentAt }) => sentAt);
  await conversation.startFrom(all[3]);
  expect(shown()).toEqual([2, 3, 4, 5, 6]);
  // It comes with its own page. Showing it now would hide that others are missing.
  conversation.onMessage(message(10));
  expect(shown()).toEqual([2, 3, 4, 5, 6]);
  await conversation.onReconnect();
  expect(shown().slice(-5)).toEqual([2, 3, 4, 5, 6]);
  expect(shown()).not.toContain(7);
  (await conversation.loadNewer())();
  const showLast = await conversation.loadNewer();
  // Arrives after the server has answered, but before that is on the screen.
  conversation.onMessage(message(10));
  // A change to an old message still comes with its own page.
  if (conversation.older) conversation.onMessage(message(1));
  showLast();
  expect(conversation.newer).toBeNull();
  conversation.onMessage(message(11));
  expect(shown().slice(-6)).toEqual([6, 7, 8, 9, 10, 11]);
});
