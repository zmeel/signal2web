import { count } from '../count.ts';
import { formatDate } from '../dates.ts';
import { fold } from '../messages/message-index.ts';
import type { ChatExport } from './chat-export.ts';
import type { ChosenExport } from './chat-importer.ts';
import type { StoredChat } from './stored-chat.ts';

/** What the form knows about one export. */
export interface Choice {
  readonly source: ChatExport;
  title: string;
  /** The place of the user in the list of people, "none", or empty before they choose. */
  own: string;
  /** Undefined as long as the user has not decided. */
  isReplacing: boolean | undefined;
}

export function startChoice(source: ChatExport, stored: readonly StoredChat[]): Choice {
  const ownName = guessOwnName(source, stored);
  const own = ownName === undefined ? '' : String(source.people.indexOf(ownName));
  return { source, title: source.title, own, isReplacing: undefined };
}

/** Unless the user decides otherwise, nothing is replaced at the cost of messages or photos. */
export function willReplace({ source, isReplacing }: Choice, earlier: StoredChat): boolean {
  return isReplacing ?? !describeLoss(source, earlier);
}

export function toChosen(choice: Choice, stored: readonly StoredChat[]): ChosenExport {
  const { source, title, own } = choice;
  const earlier = findEarlier(title, stored);
  const replaces = earlier && willReplace(choice, earlier) ? earlier.chatId : null;
  return { source, title: title.trim(), ownName: source.people[Number(own)] ?? null, replaces };
}

/** An export does not tell who made it. Returns nothing if that is not clear either. */
export function guessOwnName(
  { title, people }: Pick<ChatExport, 'title' | 'people'>,
  stored: readonly StoredChat[]
): string | undefined {
  const known = people.find((name) => stored.some(({ ownName }) => ownName === name));
  if (known) return known;
  const others = people.filter((name) => fold(name) !== fold(title));
  // In a chat with one person, that is who it is named after.
  return people.length === 2 && others.length === 1 ? others[0] : undefined;
}

/** The same chat from an earlier export, as far as the name tells. */
export function findEarlier(title: string, stored: readonly StoredChat[]): StoredChat | undefined {
  return stored.find((chat) => fold(chat.title) === fold(title.trim()));
}

/** WhatsApp leaves out old messages when a chat is long. Returns what replacing would cost. */
export function describeLoss(
  { from, files }: Pick<ChatExport, 'from' | 'files'>,
  earlier: StoredChat
): string | undefined {
  const losses = [
    from > earlier.from &&
      `the messages before ${formatDate(from)}, because the new export starts later`,
    files < earlier.files &&
      `photos and files, because the new export has ${files} of them and the old one ${earlier.files}`
  ].filter((loss) => loss !== false);
  return losses.length > 0 ? `Replacing it deletes ${losses.join(', and ')}.` : undefined;
}

interface Described {
  readonly messages: number;
  readonly files: number;
  readonly from: number;
  readonly until: number;
}

export function describeChat({ messages, files, from, until }: Described): string {
  const [first, last] = [formatDate(from), formatDate(until)];
  const period = first === last ? first : `${first} – ${last}`;
  const parts = [count(messages, 'message'), files > 0 && count(files, 'file'), period];
  return parts.filter(Boolean).join(' · ');
}
