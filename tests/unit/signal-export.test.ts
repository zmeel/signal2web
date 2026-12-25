import { expect, test } from 'vitest';
import { surveyExport, type Contact } from '../../src/lib/client/history-import/overview.ts';
import { limitText } from '../../src/lib/client/history-import/request-size.ts';
import { readLines, SignalExport } from '../../src/lib/client/history-import/signal-export.ts';
import { readExportFolder } from '../support/export-folder.ts';

const main = 'main.jsonl';

function lines(...frames: object[]): string {
  return frames.map((frame) => JSON.stringify(frame)).join('\n');
}

const account = { account: {} };
const self = { recipient: { id: '1', self: {} } };
const chat = { chat: { id: '1', recipientId: '2' } };
const standardMessage = { text: { body: 'Hello' } };
const greeting = {
  chatItem: { chatId: '1', authorId: '1', dateSent: '1600000000000', standardMessage }
};

function group(id: string, title: string) {
  return { recipient: { id, group: { snapshot: { title: { title } } } } };
}

function known(address: string, title: string): Contact {
  return { kind: 'group', address, title };
}

async function survey(content: string, contacts: Contact[] = []) {
  const source = await SignalExport.open(readExportFolder({ [main]: content }));
  return (await surveyExport(source, contacts)).chats;
}

test('refuses a folder that is not an export', async () => {
  const other = [new File(['Hello'], 'notes.txt')];
  await expect(SignalExport.open(other)).rejects.toThrow('not_an_export');
  await expect(SignalExport.open([])).rejects.toThrow('not_an_export');
});

test('refuses several exports at once', async () => {
  const files = [...readExportFolder(), ...readExportFolder()];
  await expect(SignalExport.open(files)).rejects.toThrow('several_exports');
});

test('refuses a format from the future', async () => {
  const files = readExportFolder({ 'metadata.json': '{"version":2}' });
  await expect(SignalExport.open(files)).rejects.toThrow('newer_version');
});

test('describes the chats in an export, most recent first', async () => {
  const source = await SignalExport.open(readExportFolder());
  const { chats } = await surveyExport(source, [known('group.hikers', 'Weekend hikers')]);
  expect(chats.map(({ title, messages }) => [title, messages])).toEqual([
    ['Weekend hikers', 3],
    ['Nora Quill', 9],
    ['Rowing club', 2],
    ['Old Phone', 1]
  ]);
  expect(chats[0]?.address).toBe('group.hikers');
  expect(chats[2]?.address).toBeUndefined();
});

test('leaves the choice to the user when groups have the same name', async () => {
  const content = lines(account, self, group('2', 'Friends'), chat, greeting);
  const one = known('group.1', 'Friends');
  expect((await survey(content, [one]))[0]?.address).toBe('group.1');
  const twoKnown = await survey(content, [one, known('group.2', 'Friends')]);
  expect(twoKnown[0]?.address).toBeUndefined();
  const second = { chatItem: { ...greeting.chatItem, chatId: '2', dateSent: '1600000000001' } };
  const secondChat = { chat: { id: '2', recipientId: '3' } };
  const both = [group('3', 'Friends'), secondChat, greeting, second];
  const twoExported = await survey(lines(account, self, group('2', 'Friends'), chat, ...both), [
    one
  ]);
  expect(twoExported.map(({ address }) => address)).toEqual([undefined, undefined]);
  expect(twoExported[0]?.formerAddress).not.toBe(twoExported[1]?.formerAddress);
});

test('never matches groups without a name', async () => {
  const content = lines(account, self, group('2', ''), chat, greeting);
  const [found] = await survey(content, [known('group.1', ''), known('group.2', 'Unnamed group')]);
  expect(found).toMatchObject({ title: 'Unnamed group', address: undefined });
});

test('skips lines that are damaged or unknown', async () => {
  const content = `not json\n${lines({ future: {} }, account, self, group('2', 'Friends'), chat)}`;
  const chats = await survey(`${content}\n{"chatItem":{"dateSent":{}}}\n${lines(greeting)}`);
  expect(chats).toMatchObject([{ title: 'Friends', messages: 1 }]);
});

test('leaves out a disappearing message, should an export contain one', async () => {
  const timed = { chatItem: { ...greeting.chatItem, expiresInMs: '60000' } };
  expect(await survey(lines(account, self, group('2', 'Friends'), chat, timed))).toEqual([]);
});

test('reads lines that are spread over parts of a file', async () => {
  const parts = ['é'.repeat(70_000), '', 'last'];
  const found: string[] = [];
  for await (const line of readLines(new Blob([parts.join('\n')]))) found.push(line);
  expect(found).toEqual(parts);
});

test('shortens a text that the server would refuse', () => {
  expect(limitText('Hello')).toBe('Hello');
  expect(limitText('😀'.repeat(10), 5)).toBe('😀😀\uFFFD…');
});
