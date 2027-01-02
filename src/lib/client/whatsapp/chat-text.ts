import { readMoments, type WrittenMoment } from './date-order.ts';

/** A message as it is in the text of an export. */
export interface WrittenMessage {
  readonly sentAt: number;
  readonly author: string | undefined;
  readonly text: string;
  /** The name of the file that came with it, even if that is not in the export. */
  readonly fileName?: string;
  readonly isEdited?: true;
  readonly isRemark?: true;
}

interface Line {
  readonly moment: WrittenMoment;
  text: string;
}

/** Some languages have spaces in the date, or a word between the date and the time. */
const date = String.raw`(\d{1,4})[-./]\s?(\d{1,2})[-./]\s?(\d{1,4})[,.]?\s+(?:[^\d\s]{1,8}\s+)?`;
const time = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s?([ap])\.?\s?m\.?)?`;
/** An iPhone writes "[31-12-2024 23:59:58] Mira: Hello". */
const withBrackets = new RegExp(String.raw`^\u200e?\[${date}${time}\]\s?(.*)$`, 'iu');
/** An Android phone writes "31-12-2024 23:59 - Mira: Hello". */
const withDash = new RegExp(String.raw`^\u200e?${date}${time}\s-\s(.*)$`, 'iu');

/** WhatsApp puts this invisible mark in front of its own words, in every language. */
const mark = '\u200e';
/** Such as "<attached: 00000012-PHOTO.jpg>" or "<bijgevoegd: 00000012-PHOTO.jpg>". */
const attached = /(\u200e?)<[^<>:\n]+:\s([^<>\n]+)>/gu;
/** Such as "IMG-20241231-WA0001.jpg (file attached)", on a line of its own. */
const attachedBelow = /^\u200e?([^\n]+\.\w{1,5}) \([^()\n]+\)(?=\n|$)/u;
/** Such as "<This message was edited>". */
const edited = /\s?\u200e<[^<>:\n]+>\s*$/u;

function splitLine(line: string, pattern: RegExp): Line | undefined {
  const parts = pattern.exec(line);
  if (!parts) return undefined;
  const [, first = '', second = '', third = '', hour, minute, seconds, half, text = ''] = parts;
  const moment: WrittenMoment = {
    date: [first, second, third],
    hour: Number(hour),
    minute: Number(minute),
    second: Number(seconds ?? 0),
    half: half?.toLowerCase() as 'a' | 'p' | undefined
  };
  return { moment, text };
}

/** A line without a date belongs to the message before it. */
function splitLines(content: string): Line[] {
  const all = content.replace(/^\ufeff/, '').split(/\r?\n/);
  const first = all.find((line) => withBrackets.test(line) || withDash.test(line)) ?? '';
  const pattern = withBrackets.test(first) ? withBrackets : withDash;
  const lines: Line[] = [];
  for (const line of all) {
    const start = splitLine(line, pattern);
    const previous = lines.at(-1);
    if (start) lines.push(start);
    else if (previous) previous.text += `\n${line}`;
  }
  return lines;
}

/** A line with an impossible date gets the time of the one before it. */
function readLines(content: string): { sentAt: number; text: string }[] {
  const lines = splitLines(content);
  const times = readMoments(lines.map(({ moment }) => moment));
  let latest = times.find((one) => one !== undefined) ?? 0;
  return lines.map(({ text }, index) => {
    latest = times[index] ?? latest;
    return { sentAt: latest, text };
  });
}

function clean(text: string): string {
  return text.replaceAll(mark, '').trim();
}

/** Anyone can type this, so it counts only with the mark, or if there really is such a file. */
function findFile(text: string, isInExport: (name: string) => boolean) {
  for (const [whole, hasMark, file = ''] of text.matchAll(attached)) {
    const isFile = hasMark || isInExport(clean(file));
    if (isFile) return { fileName: clean(file), rest: text.replace(whole, '') };
  }
  const below = attachedBelow.exec(text);
  const name = clean(below?.[1] ?? '');
  if (!below || !isInExport(name)) return { rest: text };
  return { fileName: name, rest: text.slice(below[0].length) };
}

function readMessage(
  { sentAt, text: line }: { sentAt: number; text: string },
  isInExport: (name: string) => boolean
): WrittenMessage {
  const end = line.indexOf(': ');
  const author = end > 0 ? clean(line.slice(0, end)) : undefined;
  const written = author ? line.slice(end + 2) : line;
  const { fileName, rest } = findFile(written, isInExport);
  const isEdited = edited.test(rest);
  const isRemark = !fileName && written.startsWith(mark);
  return {
    sentAt,
    author,
    text: clean(rest.replace(edited, '')),
    ...(fileName && { fileName }),
    ...(isEdited && { isEdited }),
    ...(isRemark && { isRemark })
  };
}

/**
 * An iPhone writes the name of the group, or of the other person, in front of what WhatsApp
 * reports about the chat itself. Nobody by the name of the group ever says anything.
 */
function removeChatAsAuthor(messages: readonly WrittenMessage[]): WrittenMessage[] {
  const chatName = messages[0]?.isRemark ? messages[0].author : undefined;
  const isPerson = messages.some(({ author, isRemark }) => author === chatName && !isRemark);
  return messages.map((message, index) => {
    const isAboutChat = message.author === chatName && (index === 0 || !isPerson);
    return chatName && isAboutChat ? { ...message, author: undefined } : message;
  });
}

/** Reads the text of an export from WhatsApp, in any language. Returns nothing for other text. */
export function readChatText(
  content: string,
  isInExport: (name: string) => boolean = () => false
): WrittenMessage[] {
  return removeChatAsAuthor(readLines(content).map((line) => readMessage(line, isInExport)));
}
