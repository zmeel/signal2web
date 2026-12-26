import { expect, test } from 'vitest';
import { listMessages, type PagePosition } from '../../src/lib/server/messaging/messages.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { incoming } from './support/incoming.ts';

type TestApp = ReturnType<typeof createTestApp>;

/** Reads page after page, starting before or after the given position. */
function readPages(
  app: TestApp,
  userId: string,
  direction: 'before' | 'after',
  start?: PagePosition
) {
  const [seen, database] = [[] as string[], app.context.database];
  let position = start;
  do {
    const page = listMessages(database, userId, { [direction]: position, size: 50 });
    seen.push(...page.messages.map(({ id }) => id));
    const [sentAt, id = ''] = page.next?.split('.') ?? [];
    position = page.next ? { sentAt: Number(sentAt), id } : undefined;
  } while (position);
  return seen;
}

test('pages contain every message once, in both directions', async () => {
  const app = createTestApp();
  const alice = await addLinkedUser(app.context, 'Alice');
  // Equal times are the difficult case for paging.
  for (let index = 0; index < 120; index += 1) {
    const author = { address: `author-${index}`, name: 'Author' };
    await receiveMessage(app.context, alice.id, incoming({ author, sentAt: 1000 }));
  }
  const older = readPages(app, alice.id, 'before');
  expect(new Set(older).size).toBe(120);
  const newer = readPages(app, alice.id, 'after', { sentAt: 1000, id: older.at(-1) ?? '' });
  expect(newer).toEqual(older.toReversed().slice(1));
});
