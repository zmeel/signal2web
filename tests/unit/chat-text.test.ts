import { expect, test } from 'vitest';
import { readChatText } from '../../src/lib/client/whatsapp/chat-text.ts';
import { groupText, mark, pictureName } from '../support/whatsapp-export.ts';

function at(year: number, month: number, day: number, hour: number, minute: number, second = 0) {
  return new Date(year, month, day, hour, minute, second).getTime();
}

test('reads an export from an iPhone in Dutch', () => {
  const messages = readChatText(groupText);
  expect(messages).toHaveLength(10);
  expect(messages[2]).toEqual({
    sentAt: at(2023, 2, 17, 20, 16, 40),
    author: 'Joost de Graaf',
    text: 'Wie gaat er zaterdag mee roeien?'
  });
  expect(messages[3]?.text).toBe('Ik!\nNeem jij de sleutel van het botenhuis mee?');
  expect(messages[6]).toMatchObject({ text: 'De steiger is om 9:30 open', isEdited: true });
});

test('recognises files, with or without a text', () => {
  const messages = readChatText(groupText);
  expect(messages[4]).toMatchObject({ text: 'Wat een uitzicht', fileName: pictureName });
  expect(messages[7]).toMatchObject({
    text: 'Rooster.pdf • 1 pagina',
    fileName: '00000008-Rooster.pdf'
  });
});

test('separates what WhatsApp says from what people say', () => {
  const messages = readChatText(groupText);
  expect(messages.slice(0, 2).map(({ author }) => author)).toEqual([undefined, undefined]);
  expect(messages[5]).toMatchObject({ author: 'Joost de Graaf', isRemark: true });
  expect(messages[8]).toMatchObject({ text: 'Dit bericht is verwijderd.', isRemark: true });
});

test('a chat with one person keeps the remarks about their messages', () => {
  const messages = readChatText(
    [
      `[1-5-2024, 10:00:00] Nora: ${mark}Berichten zijn end-to-end versleuteld.`,
      '[1-5-2024, 10:00:00] Nora: Hoi!',
      `[1-5-2024, 10:01:00] Nora: ${mark}audio weggelaten`
    ].join('\n')
  );
  expect(messages.map(({ author }) => author)).toEqual([undefined, 'Nora', 'Nora']);
});

test('only believes that a file is attached if WhatsApp says so', () => {
  const [message] = readChatText('[1-5-2024 10:00:00] Sam: <bijgevoegd: 00000001-PHOTO.jpg>');
  expect(message?.fileName).toBeUndefined();
  expect(message?.text).toBe('<bijgevoegd: 00000001-PHOTO.jpg>');
});

test('also finds a file without the mark, if it is in the export', () => {
  const text = '[1-5-2024 10:00:00] Sam: <b> kijk <bijgevoegd: 00000001-PHOTO.jpg>';
  const [message] = readChatText(text, (name) => name === '00000001-PHOTO.jpg');
  expect(message).toMatchObject({ text: '<b> kijk', fileName: '00000001-PHOTO.jpg' });
});

test('reads dates with spaces, or with a word before the time', () => {
  const text = '[1. 5. 2024, 10:00:00] Sam: een\n[2/5/2024 à 11:30:00] Sam: twee';
  const times = readChatText(text).map(({ sentAt }) => sentAt);
  expect(times).toEqual([at(2024, 4, 1, 10, 0), at(2024, 4, 2, 11, 30)]);
});

test('reads an export from an Android phone', () => {
  const text = [
    '31-12-2023 23:58 - Berichten en oproepen worden end-to-end versleuteld.',
    '31-12-2023 23:59 - Sam: IMG-20231231-WA0001.jpg (bestand bijgevoegd)',
    'Bijna twaalf uur'
  ].join('\n');
  const messages = readChatText(text, (name) => name === 'IMG-20231231-WA0001.jpg');
  expect(messages[0]).toMatchObject({ author: undefined });
  expect(messages[1]).toMatchObject({
    author: 'Sam',
    fileName: 'IMG-20231231-WA0001.jpg',
    text: 'Bijna twaalf uur'
  });
});

test('reads a clock of twelve hours and American dates', () => {
  const text = [
    '[3/4/24, 12:05:00\u202fAM] Sam: night',
    '[3/5/24, 1:05:00\u202fPM] Sam: afternoon'
  ].join('\n');
  const times = readChatText(text).map(({ sentAt }) => sentAt);
  expect(times).toEqual([at(2024, 2, 4, 0, 5), at(2024, 2, 5, 13, 5)]);
});

test('finds out the order of the date from the whole chat', () => {
  const dates = ['1/2/2024', '1/3/2024', '1/13/2024', '2/1/2024'];
  const text = dates.map((date) => `[${date} 10:00:00] Sam: hi`).join('\n');
  expect(readChatText(text)[3]?.sentAt).toBe(at(2024, 1, 1, 10, 0));
  const ours = ['1/2/2024', '1/3/2024', '2/3/2024', '1/4/2024'];
  const other = ours.map((date) => `[${date} 10:00:00] Sam: hi`).join('\n');
  expect(readChatText(other)[3]?.sentAt).toBe(at(2024, 3, 1, 10, 0));
});

test('a date inside a message does not start another one', () => {
  const messages = readChatText('[1-5-2024 10:00:00] Sam: lijst\n2-5-2024 11:00 - tandarts: boven');
  expect(messages).toHaveLength(1);
  expect(messages[0]?.text).toBe('lijst\n2-5-2024 11:00 - tandarts: boven');
});

test('finds nothing in another kind of text', () => {
  expect(readChatText('Boodschappen\nmelk, brood')).toEqual([]);
});
