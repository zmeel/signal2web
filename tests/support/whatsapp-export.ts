import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { exportFolder } from './export-folder.ts';
import { makeZip } from './zip.ts';

/** Invisible, and in front of everything that WhatsApp itself writes. */
export const mark = '\u200e';

const picturePath = 'files/de/de5118f4f41f852b5d8537bff3b7ac7470e0b3ef2675e372be4b324297e2e3aa.png';
export const picture = readFileSync(join(exportFolder, picturePath));
export const pictureName = '00000004-PHOTO-2023-03-18-14-02-11.png';

/** An invented chat, in the form that an iPhone in Dutch gives it. */
export const groupText = [
  `[17-03-2023 20:15:02] Roeiclub: ${mark}Berichten en gesprekken zijn end-to-end versleuteld.`,
  `[17-03-2023 20:15:02] Roeiclub: ${mark}Joost de Graaf heeft deze groep gemaakt`,
  '[17-03-2023 20:16:40] Joost de Graaf: Wie gaat er zaterdag mee roeien?',
  '[17-03-2023 20:18:05] Mira Zandstra: Ik!\nNeem jij de sleutel van het botenhuis mee?',
  `${mark}[18-03-2023 14:02:11] Mira Zandstra: Wat een uitzicht ${mark}<bijgevoegd: ${pictureName}>`,
  `[18-03-2023 14:05:30] Joost de Graaf: ${mark}afbeelding weggelaten`,
  `[18-03-2023 19:44:09] Zoë Hendriks: De steiger is om 9:30 open ${mark}<Dit bericht is bewerkt>`,
  `${mark}[02-04-2023 09:12:00] Zoë Hendriks: Rooster.pdf • ${mark}1 pagina ${mark}<bijgevoegd: 00000008-Rooster.pdf>`,
  `[02-04-2023 09:13:21] Mira Zandstra: ${mark}Dit bericht is verwijderd.`,
  '[02-04-2023 09:20:00] Joost de Graaf: Zie https://example.com/rooster voor de tijden',
  ''
].join('\r\n');

export const groupFiles = {
  [pictureName]: picture,
  '00000008-Rooster.pdf': '%PDF-1.4 invented',
  '_chat.txt': groupText
};

export function makeExport(files: Parameters<typeof makeZip>[0] = groupFiles): Buffer<ArrayBuffer> {
  return makeZip(files);
}

/** A chat with this many messages, one each hour. */
export function longText(messages: number, firstYear = 2019): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return Array.from({ length: messages }, (_, index) => {
    const at = new Date(firstYear, 0, 1, index);
    const date = `${two(at.getDate())}-${two(at.getMonth() + 1)}-${at.getFullYear()}`;
    const author = index % 3 === 0 ? 'Nora Quill' : 'Sam';
    return `[${date} ${two(at.getHours())}:00:00] ${author}: Bericht nummer ${index + 1}`;
  }).join('\r\n');
}
