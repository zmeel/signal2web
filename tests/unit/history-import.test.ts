import { expect, test } from 'vitest';
import {
  HistoryImporter,
  type ImportTools
} from '../../src/lib/client/history-import/history-importer.ts';
import { surveyExport, type Contact } from '../../src/lib/client/history-import/overview.ts';
import { SignalExport } from '../../src/lib/client/history-import/signal-export.ts';
import { decryptFile } from '../../src/lib/client/messages/attachments.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { receiveMessage } from '../../src/lib/server/messaging/receive-message.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import { readExportFolder } from '../support/export-folder.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { connect } from './support/history-import.ts';
import { incoming } from './support/incoming.ts';
import { readBack } from './support/read-back.ts';

const nora = { address: '11111111-aaaa-4aaa-8aaa-111111111111', name: 'Nora Quill' };
const hikers = { kind: 'group', address: 'group.hikers', title: 'Weekend hikers' } as const;
const contacts: Contact[] = [
  { kind: 'direct', address: 'own-address', title: 'Note to Self' },
  hikers
];

async function runImport(context: AppContext, user: LinkedUser) {
  const source = await SignalExport.open(readExportFolder());
  const overview = await surveyExport(source, contacts);
  const chosen = overview.chats.map((chat) => {
    return { ...chat, address: chat.address ?? chat.formerAddress };
  });
  const progress = { done: 0, added: 0, missingFiles: 0 };
  const api = connect(context, user.id);
  const tools: ImportTools = { publicKey: user.keyPair.publicKey, api, progress };
  await new HistoryImporter({ source, overview, chosen }, tools).run();
  return progress;
}

async function setUp(settings: Record<string, string> = {}) {
  const { context } = createTestApp(settings);
  return { context, user: await addLinkedUser(context, 'Robin') };
}

test('imports every chat, and nothing that is not a message', async () => {
  const { context, user } = await setUp();
  const progress = await runImport(context, user);
  const { chats, messages } = await readBack(context, user);
  expect(chats.map(({ title }) => title).toSorted()).toEqual([
    'Nora Quill',
    'Note to Self',
    'Old Phone',
    'Rowing club',
    'Weekend hikers'
  ]);
  expect(messages).toHaveLength(16);
  expect(progress).toEqual({ done: 16, added: 16, missingFiles: 1 });
});

test('puts messages in the chats that Signal uses from now on', async () => {
  const { context, user } = await setUp();
  await runImport(context, user);
  const { chats } = await readBack(context, user);
  const find = (name: string) => chats.find(({ title }) => title === name);
  expect(find('Nora Quill')).toMatchObject({ address: nora.address, isArchived: false });
  expect(find('Weekend hikers')).toMatchObject({ address: hikers.address, isArchived: true });
  expect(find('Note to Self')?.address).toBe('own-address');
  expect(find('Old Phone')?.address).toBe('+15550100005');
  expect(find('Rowing club')?.address).toMatch(/^group\.former\.[0-9a-f]{64}$/);
});

test('keeps replies, reactions, edits, mentions and deletions', async () => {
  const { context, user } = await setUp();
  await runImport(context, user);
  const { messages } = await readBack(context, user);
  const find = (text: string) => messages.find((message) => message.text.includes(text));
  const question = find('blue notebook');
  expect(question).toMatchObject({ author: nora, sentAt: Date.parse('2023-03-04T09:00:00Z') });
  const answer = find('under the piano');
  expect(answer?.author).toBeUndefined();
  expect(answer?.quote).toMatchObject({ author: nora, messageId: question?.messageId });
  expect(answer?.reactions).toMatchObject([{ author: nora, emoji: '🎉' }, { emoji: '😀' }]);
  const edited = find('See you at eight');
  expect(edited).toMatchObject({ isEdited: true, sentAt: Date.parse('2023-03-06T08:00:00Z') });
  expect(find('Training starts')?.text).toBe('Training starts early, @Nora Quill and all');
  expect(find('A long story.')?.text).toHaveLength('A long story. '.length * 400);
  expect(messages.filter(({ isDeleted }) => isDeleted)).toHaveLength(1);
  const notices = messages.flatMap(({ notice }) => notice ?? []);
  expect(notices.toSorted()).toEqual(['poll', 'sticker', 'view_once']);
});

test('stores files in a form that only the user can open', async () => {
  const { context, user } = await setUp();
  await runImport(context, user);
  const { messages } = await readBack(context, user);
  const files = messages.flatMap(({ attachments }) => attachments);
  const [view] = files.filter(({ name }) => name === 'view.png');
  expect(files.find(({ name }) => name === 'tickets.pdf')?.missing).toBe('not_exported');
  const { id = '', key = '' } = view?.stored ?? {};
  const stored = context.attachmentFiles.read(user.id, id);
  const encrypted = new Uint8Array(await new Response(stored).arrayBuffer());
  expect(Buffer.from(encrypted).includes('PNG')).toBe(false);
  const opened = await decryptFile(encrypted, key);
  const original = readExportFolder().find(({ name }) => name.endsWith('.png'));
  expect(await opened.bytes()).toEqual(await original?.bytes());
  expect(queryAll(context.database, 'SELECT id FROM uploads')).toEqual([]);
});

test('can be repeated without adding anything twice', async () => {
  const { context, user } = await setUp();
  await runImport(context, user);
  const again = await runImport(context, user);
  expect(again).toEqual({ done: 16, added: 0, missingFiles: 0 });
  const { chats, messages } = await readBack(context, user);
  expect([chats.length, messages.length]).toEqual([5, 16]);
});

test('recognises a message that arrived through Signal before', async () => {
  const { context, user } = await setUp();
  const chat = { kind: 'direct', address: nora.address, title: nora.name } as const;
  const sentAt = Date.parse('2023-03-04T09:00:00Z');
  const text = 'Did you find the blue notebook?';
  await receiveMessage(context, user.id, incoming({ chat, author: nora, sentAt, text }));
  expect((await runImport(context, user)).added).toBe(15);
  const { messages } = await readBack(context, user);
  const [original, ...others] = messages.filter((message) => message.text === text);
  expect(others).toEqual([]);
  const answer = messages.find((message) => message.quote);
  expect(answer?.quote?.messageId).toBe(original?.messageId);
});

test('old messages count as read, and newer ones stay unread', async () => {
  const { context, user } = await setUp();
  const chat = { kind: 'direct', address: nora.address, title: nora.name } as const;
  await receiveMessage(context, user.id, incoming({ chat, author: nora }));
  await runImport(context, user);
  const { chats } = await readBack(context, user);
  expect(chats.map(({ unread }) => unread).toSorted()).toEqual([0, 0, 0, 0, 1]);
  expect(chats[0]).toMatchObject({ title: nora.name, unread: 1 });
});

test('imports the messages even if there is no room for files', async () => {
  const { context, user } = await setUp();
  const config = { ...context.config, storagePerUser: 10 };
  const progress = await runImport({ ...context, config }, user);
  expect(progress).toEqual({ done: 16, added: 16, missingFiles: 2 });
  const { messages } = await readBack(context, user);
  const files = messages.flatMap(({ attachments }) => attachments);
  expect(files.find(({ name }) => name === 'view.png')?.missing).toBe('storage_full');
});
