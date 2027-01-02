import { expect, test } from 'vitest';
import { ZipFile } from '../../src/lib/client/whatsapp/zip-file.ts';
import { makeZip } from '../support/zip.ts';
import { first } from './support/first.ts';

const files = { '_chat.txt': 'Hallo daar. '.repeat(500), 'foto één.jpg': Buffer.from([1, 2, 3]) };

async function readAll(zip: ZipFile): Promise<Record<string, string>> {
  const pairs = zip.entries.map(async (entry) => {
    return [entry.name, await (await zip.read(entry)).text()] as const;
  });
  return Object.fromEntries(await Promise.all(pairs));
}

const expected = Object.fromEntries(
  Object.entries(files).map(([name, content]) => [name, content.toString()])
);

test('reads compressed and uncompressed files', async () => {
  const zip = await ZipFile.open(new Blob([makeZip(files)]));
  expect(await readAll(zip)).toEqual(expected);
});

test('reads the form that is used for more than 4 GB', async () => {
  const zip = await ZipFile.open(new Blob([makeZip(files, { isLarge: true })]));
  expect(await readAll(zip)).toEqual(expected);
});

test('finds the list of files in front of a comment', async () => {
  const zip = await ZipFile.open(new Blob([makeZip(files, { comment: 'Made for a test' })]));
  expect(zip.entries).toHaveLength(2);
});

test('refuses files that are not complete ZIP files', async () => {
  const whole = makeZip(files);
  const broken = [
    Buffer.from('Hello'),
    Buffer.alloc(0),
    whole.subarray(0, -30),
    whole.subarray(40)
  ];
  for (const content of broken) {
    await expect(ZipFile.open(new Blob([content]))).rejects.toThrow();
  }
});

test('stops when a file turns out larger than announced', async () => {
  const zip = await ZipFile.open(new Blob([makeZip({ 'bomb.txt': 'a'.repeat(1_000_000) })]));
  const entry = first(zip.entries);
  await expect(zip.read({ ...entry, size: 1000 })).rejects.toThrow('larger than announced');
});

test('does not read a file with a password', async () => {
  const zip = await ZipFile.open(new Blob([makeZip(files)]));
  const entry = first(zip.entries);
  await expect(zip.read({ ...entry, flags: 1 })).rejects.toThrow('password');
});
