import { expect, test, vi } from 'vitest';
import {
  createSession,
  deleteSession,
  findSession
} from '../../src/lib/server/accounts/sessions.ts';
import { setUserDisabled } from '../../src/lib/server/accounts/users.ts';
import { openEventStream } from '../../src/lib/server/http/event-stream.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { incoming } from './support/incoming.ts';

function openPage(context: AppContext, { id: userId, passkeyId }: LinkedUser) {
  const token = createSession(context.database, { userId, passkeyId, device: 'Test' });
  const session = findSession(context.database, token);
  if (!session) throw new Error('Session is missing');
  const received: string[] = [];
  const page = { session, received, isClosed: false };
  const body = openEventStream(context, session).body?.pipeThrough(new TextDecoderStream());
  const collect = new WritableStream<string>({ write: (text) => void received.push(text) });
  void body?.pipeTo(collect).then(() => (page.isClosed = true));
  return page;
}

function countMessages({ received }: { received: string[] }): number {
  return received.join('').split('data: ').length - 1;
}

async function setUp() {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  return { context, alice, bob };
}

test('a live message reaches all pages of its owner and nobody else', async () => {
  const { context, alice, bob } = await setUp();
  const pages = [openPage(context, alice), openPage(context, alice)];
  const other = openPage(context, bob);
  await receiveMessage(context, alice.id, incoming());
  await vi.waitFor(() => expect(pages.map(countMessages)).toEqual([1, 1]));
  // Something for the other user proves that their page was listening all along.
  await receiveMessage(context, bob.id, incoming());
  await vi.waitFor(() => expect(countMessages(other)).toBe(1));
  expect(pages.map(countMessages)).toEqual([1, 1]);
});

test('a page whose session was ended gets nothing more', async () => {
  const { context, alice } = await setUp();
  const page = openPage(context, alice);
  deleteSession(context.database, alice.id, page.session.id);
  await receiveMessage(context, alice.id, incoming());
  await vi.waitFor(() => expect(page.isClosed).toBe(true));
  expect(countMessages(page)).toBe(0);
});

test('a page of a disabled user gets nothing more', async () => {
  const { context, alice } = await setUp();
  const page = openPage(context, alice);
  setUserDisabled(context.database, alice.id, true);
  await receiveMessage(context, alice.id, incoming());
  await vi.waitFor(() => expect(page.isClosed).toBe(true));
  expect(countMessages(page)).toBe(0);
});

test('closes the oldest page when one user opens too many', async () => {
  const { context, alice } = await setUp();
  const pages = Array.from({ length: 21 }, () => openPage(context, alice));
  await vi.waitFor(() => expect(pages[0]?.isClosed).toBe(true));
  expect(pages.slice(1).some(({ isClosed }) => isClosed)).toBe(false);
});
