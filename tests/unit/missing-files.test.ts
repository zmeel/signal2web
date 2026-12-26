import { expect, test } from 'vitest';
import { decryptFile } from '../../src/lib/client/messages/attachments.ts';
import type { Message } from '../../src/lib/client/messages/open-sealed.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { receiveDeletion } from '../../src/lib/server/messaging/remote-deletion.ts';
import { deleteMessages } from '../../src/lib/server/messaging/removal.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import { readExportFolder, readExportWithoutMedia } from '../support/export-folder.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { nora, runImport } from './support/history-import.ts';
import { readBack } from './support/read-back.ts';

/** A user who imported their history without the files. */
async function setUp() {
  const { context } = createTestApp();
  const user = await addLinkedUser(context, 'Robin');
  const progress = await runImport(context, user, readExportWithoutMedia());
  return { context, user, progress };
}

async function readMessages(context: AppContext, user: LinkedUser): Promise<readonly Message[]> {
  return (await readBack(context, user)).messages;
}

const hasView = ({ attachments }: Message) => attachments.some(({ name }) => /view/.test(name));

test('adds files to messages that were imported without them', async () => {
  const { context, user, progress } = await setUp();
  expect(progress).toEqual({ done: 16, added: 16, addedFiles: 0, missingFiles: 2 });
  const again = await runImport(context, user);
  expect(again).toEqual({ done: 16, added: 0, addedFiles: 1, missingFiles: 0 });
  const files = (await readMessages(context, user)).flatMap(({ attachments }) => attachments);
  const { stored, missing } = files.find(({ name }) => name === 'view.png') ?? {};
  expect(missing).toBeUndefined();
  const content = context.attachmentFiles.read(user.id, stored?.id ?? '');
  const encrypted = new Uint8Array(await new Response(content).arrayBuffer());
  const opened = await decryptFile(encrypted, stored?.key ?? '');
  const original = readExportFolder().find(({ name }) => name.endsWith('.png'));
  expect(await opened.bytes()).toEqual(await original?.bytes());
  expect(queryAll(context.database, 'SELECT id FROM uploads')).toEqual([]);
});

test('changes nothing else about the messages', async () => {
  const { context, user } = await setUp();
  const before = await readMessages(context, user);
  await runImport(context, user);
  const after = await readMessages(context, user);
  const isSame = (message: Message) => !hasView(message) && !message.text.startsWith('A long');
  expect(after.filter(isSame)).toEqual(before.filter(isSame));
  const [old, completed] = [before.find(hasView), after.find(hasView)];
  expect({ ...completed, attachments: [] }).toEqual({ ...old, attachments: [] });
});

test('completes a very long text, which Signal exports as a file', async () => {
  const { context, user } = await setUp();
  const read = async () =>
    (await readMessages(context, user)).find(({ text }) => text.startsWith('A long story.'))?.text;
  expect((await read())?.length).toBeLessThan(100);
  await runImport(context, user);
  expect(await read()).toBe('A long story. '.repeat(400));
});

test('importing the files again changes nothing', async () => {
  const { context, user } = await setUp();
  await runImport(context, user);
  const before = queryAll(context.database, 'SELECT sealed FROM messages ORDER BY id');
  const again = await runImport(context, user);
  expect(again).toEqual({ done: 16, added: 0, addedFiles: 0, missingFiles: 0 });
  expect(queryAll(context.database, 'SELECT sealed FROM messages ORDER BY id')).toEqual(before);
  expect(queryAll(context.database, 'SELECT id FROM attachments')).toHaveLength(1);
});

test('does not bring back what the author deleted for everyone', async () => {
  const { context, user } = await setUp();
  const target = (await readMessages(context, user)).find(hasView);
  const deletion = {
    chatAddress: nora.address,
    author: target?.author,
    sentAt: target?.sentAt ?? 0
  };
  await receiveDeletion(context, user.id, deletion);
  expect((await runImport(context, user)).addedFiles).toBe(0);
  const after = await readMessages(context, user);
  const deleted = after.find(({ messageId }) => messageId === target?.messageId);
  expect(deleted).toMatchObject({ isDeleted: true, attachments: [] });
});

test('files for which there was no room can be added later', async () => {
  const { context, user } = await setUp();
  const config = { ...context.config, storagePerUser: 10 };
  const full = await runImport({ ...context, config }, user);
  expect(full).toEqual({ done: 16, added: 0, addedFiles: 0, missingFiles: 1 });
  expect((await runImport(context, user)).addedFiles).toBe(1);
});

test('deleting a completed message deletes its file', async () => {
  const { context, user } = await setUp();
  await runImport(context, user);
  const message = (await readMessages(context, user)).find(hasView);
  await deleteMessages(context, user.id, [message?.messageId ?? '']);
  expect(queryAll(context.database, 'SELECT id FROM attachments')).toEqual([]);
  expect(await context.attachmentFiles.list()).toEqual([]);
});
