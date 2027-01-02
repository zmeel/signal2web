import { expect, test, vi } from 'vitest';
import { decryptFile } from '../../src/lib/client/messages/attachments.ts';
import { guessTitle } from '../../src/lib/client/whatsapp/chat-export.ts';
import {
  describeLoss,
  findEarlier,
  guessOwnName,
  startChoice,
  toChosen
} from '../../src/lib/client/whatsapp/choices.ts';
import { fetchMessages, type StoredChat } from '../../src/lib/client/whatsapp/stored-chat.ts';
import {
  asChat,
  StoredConversation
} from '../../src/lib/client/whatsapp/stored-conversation.svelte.ts';
import type { AppContext } from '../../src/lib/server/app-context.ts';
import { queryAll } from '../../src/lib/server/storage/database.ts';
import {
  groupFiles,
  longText,
  makeExport,
  picture,
  pictureName
} from '../support/whatsapp-export.ts';
import { addLinkedUser, createTestApp, type LinkedUser } from './support/app.ts';
import { first } from './support/first.ts';
import { addChat, openExport, prepareImport, readChats } from './support/whatsapp.ts';

async function setUp(settings?: Record<string, string>) {
  const { context } = createTestApp(settings);
  const alice = await addLinkedUser(context, 'Alice');
  return { context, alice };
}

/** Opens the stored chat like the browser does, with its files coming straight from the disk. */
async function openFirst(context: AppContext, user: LinkedUser) {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (address) => {
    const id = String(address).split('/').at(-1) ?? '';
    return new Response(context.whatsappFiles.read(user.id, id));
  });
  const chat = first(await readChats(context, user));
  const messages = await fetchMessages(chat);
  fetch.mockRestore();
  return { chat, messages };
}

test('stores a chat that only the user can open', async () => {
  const { context, alice } = await setUp();
  await addChat(context, alice);
  const { chat, messages } = await openFirst(context, alice);
  expect(chat).toMatchObject({ title: 'Roeiclub', messages: 10, files: 2 });
  expect(chat.people).toEqual(['Joost de Graaf', 'Mira Zandstra', 'Zoë Hendriks']);
  expect(messages).toHaveLength(10);
  const attachment = messages[4]?.attachment;
  expect(attachment).toMatchObject({ contentType: 'image/png', size: picture.length });
  const { id, key } = attachment?.stored ?? { id: '', key: '' };
  const file = await new Response(context.whatsappFiles.read(alice.id, id)).arrayBuffer();
  expect(file.byteLength).toBeGreaterThan(picture.length);
  const opened = await decryptFile(new Uint8Array(file), key);
  expect(Buffer.from(await opened.arrayBuffer())).toEqual(picture);
});

test('says which files are missing, and keeps the messages', async () => {
  const { context, alice } = await setUp();
  const source = await openExport(makeExport({ '_chat.txt': groupFiles['_chat.txt'] }));
  await addChat(context, alice, { source });
  const { chat, messages } = await openFirst(context, alice);
  expect(chat.files).toBe(0);
  expect(messages[4]).toMatchObject({
    text: 'Wat een uitzicht',
    attachment: { missing: 'not_exported' }
  });
});

test('leaves nothing behind when it is stopped or fails', async () => {
  const { context, alice } = await setUp({ STORAGE_PER_USER_GB: '0.0000001' });
  const stopped = await prepareImport(context, alice);
  stopped.stop();
  expect(await stopped.run()).toBe(false);
  const failed = await prepareImport(context, alice);
  await expect(failed.run()).rejects.toThrow('storage_full');
  expect(queryAll(context.database, 'SELECT id FROM whatsapp_chats')).toEqual([]);
});

test('refuses what is not an export', async () => {
  await expect(openExport('Hello', 'letter.txt')).rejects.toThrow('no_messages');
  await expect(openExport('Hello', 'photo.jpg')).rejects.toThrow('not_an_export');
  await expect(openExport('Hello', 'chat.zip')).rejects.toThrow('damaged');
  const other = makeExport({ 'one.txt': 'a', 'two.txt': 'b' });
  await expect(openExport(other)).rejects.toThrow('not_an_export');
});

test('finds files with an accent in their name, however it was written', async () => {
  const name = '00000001-Café.pdf';
  const text = `[1-5-2024 10:00:00] Sam: \u200e<bijgevoegd: ${name.normalize('NFC')}>`;
  const source = await openExport(
    makeExport({ [name.normalize('NFD')]: 'content', '_chat.txt': text })
  );
  expect(source.files).toBe(1);
  expect(await (await source.read(name))?.text()).toBe('content');
});

test('guesses the name of the chat from that of the file', () => {
  expect(guessTitle('WhatsApp Chat - Nora Quill.zip')).toBe('Nora Quill');
  expect(guessTitle('WhatsApp-chat met Roeiclub (2).zip')).toBe('Roeiclub');
  expect(guessTitle('WhatsApp Chat with Sam.txt')).toBe('Sam');
  expect(guessTitle('_chat.txt')).toBe('');
});

test('guesses who the user is, if that is clear', () => {
  const pair = { title: 'Nora', people: ['Nora', 'Mira'] };
  expect(guessOwnName(pair, [])).toBe('Mira');
  const group = { title: 'Club', people: ['Nora', 'Sam', 'Mira'] };
  expect(guessOwnName(group, [])).toBeUndefined();
  expect(guessOwnName(group, [{ ownName: 'Sam' } as StoredChat])).toBe('Sam');
});

test('only replaces by itself what costs nothing', async () => {
  const { context, alice } = await setUp();
  await addChat(context, alice);
  const stored = await readChats(context, alice);
  const earlier = first(stored);
  expect(findEarlier(' roeiclub', stored)).toBe(earlier);
  const same = startChoice(await openExport(), stored);
  expect(toChosen(same, stored).replaces).toBe(earlier.chatId);
  const [, , ...later] = groupFiles['_chat.txt'].split('\r\n').slice(4);
  const shorter = await openExport(makeExport({ '_chat.txt': later.join('\r\n') }));
  const loss = describeLoss(shorter, earlier);
  expect(loss).toContain('the messages before');
  expect(loss).toContain('photos and files');
  const choice = startChoice(shorter, stored);
  expect(toChosen(choice, stored).replaces).toBeNull();
  expect(toChosen({ ...choice, isReplacing: true }, stored).replaces).toBe(earlier.chatId);
});

test('shows a long chat in parts, and searches all of it', async () => {
  const { context, alice } = await setUp();
  const source = await openExport(makeExport({ '_chat.txt': longText(1000) }));
  await addChat(context, alice, { source, title: 'Nora Quill', ownName: 'Sam' });
  const { chat, messages } = await openFirst(context, alice);
  expect(asChat(chat).kind).toBe('direct');
  const conversation = new StoredConversation(chat, messages);
  expect(conversation.messages).toHaveLength(50);
  expect(conversation.newer).toBeNull();
  const found = first(conversation.search('NUMMER 12'));
  expect(conversation.search('nummer')).toHaveLength(1000);
  conversation.showAround(found);
  expect(conversation.find(found.messageId)).toBe(found);
  await conversation.loadOlder();
  (await conversation.loadNewer())();
  expect(conversation.messages.length).toBeGreaterThan(150);
  expect(found.author).toBeUndefined();
});

test('collects the pictures, files and links of a chat', async () => {
  const { context, alice } = await setUp();
  await addChat(context, alice);
  const { chat, messages } = await openFirst(context, alice);
  const { shared } = new StoredConversation(chat, messages);
  // Without the picture that WhatsApp left out of the export.
  expect(shared.media.map(({ attachment }) => attachment.name)).toEqual([pictureName]);
  expect(shared.files.map(({ attachment }) => attachment.name)).toEqual(['00000008-Rooster.pdf']);
  expect(shared.links.map(({ address }) => address)).toEqual(['https://example.com/rooster']);
  expect(shared.isComplete).toBe(true);
});
