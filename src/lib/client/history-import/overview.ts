import type { ChatDetails } from '#lib/shared/messages.ts';
import { formerGroupPrefix } from '#lib/shared/messages.ts';
import { neutralise } from '../messages/safe-text.ts';
import { AddressBook } from './address-book.ts';
import type { ExportedChat, ExportedItem } from './export-format.ts';
import { toOldMessage, type OldMessage } from './old-message.ts';
import type { SignalExport } from './signal-export.ts';

export type Contact = Omit<ChatDetails, 'chatId'>;

/** A chat in an export that has messages. */
export interface ExportedChatSummary {
  /** Its number within the export. */
  readonly key: string;
  readonly kind: ChatDetails['kind'];
  readonly title: string;
  readonly isArchived: boolean;
  readonly messages: number;
  readonly firstAt: number;
  readonly lastAt: number;
  /** Undefined while it is not clear which group this is; an export does not tell. */
  readonly address: string | undefined;
  /** For a group that the user is no longer in. */
  readonly formerAddress: string;
}

export interface Overview {
  readonly people: AddressBook;
  readonly chats: readonly ExportedChatSummary[];
}

type Partner = Pick<ExportedChatSummary, 'kind' | 'title' | 'address'>;

interface Counted {
  readonly chat: ExportedChat;
  readonly first: OldMessage;
  messages: number;
  firstAt: number;
  lastAt: number;
}

const noteToSelf = 'Note to Self';

/** Finds out what is in an export, without keeping the messages. */
export async function surveyExport(
  source: SignalExport,
  contacts: readonly Contact[]
): Promise<Overview> {
  const people = new AddressBook();
  const counted = await countMessages(source, people);
  const partners = counted.map(({ chat }) => findPartner(chat, people, contacts));
  const isClear = isUniqueIn(partners.map((partner) => partner?.address));
  const found = counted.map((entry, index) => summarise(entry, partners[index], isClear));
  const chats = (await Promise.all(found)).flatMap((summary) => summary ?? []);
  return { people, chats: chats.toSorted((a, b) => b.lastAt - a.lastAt) };
}

/** Also fills the address book. In an export, everything comes before what refers to it. */
async function countMessages(source: SignalExport, people: AddressBook): Promise<Counted[]> {
  const chats = new Map<string, ExportedChat>();
  const counted = new Map<string, Counted>();
  for await (const { account, recipient, chat, chatItem } of source.frames()) {
    if (account) people.addAccount(account);
    if (recipient) people.add(recipient);
    if (chat) chats.set(chat.id, chat);
    if (chatItem) countMessage(chatItem, { people, chats, counted });
  }
  return [...counted.values()];
}

function countMessage(
  item: ExportedItem,
  known: {
    readonly people: AddressBook;
    readonly chats: ReadonlyMap<string, ExportedChat>;
    readonly counted: Map<string, Counted>;
  }
): void {
  const chat = known.chats.get(item.chatId);
  const message = toOldMessage(item, known.people);
  if (!chat || !message) return;
  const { sentAt } = message;
  const start = { chat, first: message, messages: 0, firstAt: sentAt, lastAt: sentAt };
  const entry = known.counted.get(chat.id) ?? start;
  entry.messages += 1;
  entry.firstAt = Math.min(entry.firstAt, sentAt);
  entry.lastAt = Math.max(entry.lastAt, sentAt);
  known.counted.set(chat.id, entry);
}

/** Undefined for chats without an address, such as the news from Signal itself. */
function findPartner(
  { recipientId }: ExportedChat,
  people: AddressBook,
  contacts: readonly Contact[]
): Partner | undefined {
  if (people.isSelf(recipientId)) {
    // The server always puts this chat first.
    const self = contacts.find(({ kind, title }) => kind === 'direct' && title === noteToSelf);
    return self && { kind: 'direct', title: noteToSelf, address: self.address };
  }
  const person = people.person(recipientId);
  if (person) return { kind: 'direct', title: person.name, address: person.address };
  const group = people.recipient(recipientId)?.group;
  if (!group) return undefined;
  const title = neutralise(group.snapshot?.title?.title ?? '').trim();
  return { kind: 'group', title: title || 'Unnamed group', address: findGroup(title, contacts) };
}

/** An export does not contain the identity of a group, so only a unique name will do. */
function findGroup(name: string, contacts: readonly Contact[]): string | undefined {
  const isSame = ({ kind, title }: Contact) =>
    kind === 'group' && neutralise(title).trim() === name;
  const [group, ...others] = name ? contacts.filter(isSame) : [];
  return others.length === 0 ? group?.address : undefined;
}

/** Two groups in an export with the same name cannot both be the one that is known here. */
function isUniqueIn(addresses: readonly (string | undefined)[]) {
  return (address: string | undefined) => addresses.filter((one) => one === address).length === 1;
}

async function summarise(
  { chat, first, messages, firstAt, lastAt }: Counted,
  partner: Partner | undefined,
  isClear: (address: string | undefined) => boolean
): Promise<ExportedChatSummary | undefined> {
  if (!partner) return undefined;
  const { kind, title, address } = partner;
  const counts = { messages, firstAt, lastAt };
  return {
    ...{ key: chat.id, kind, title, isArchived: chat.archived, ...counts },
    address: isClear(address) ? address : undefined,
    formerAddress: await createFormerAddress(first)
  };
}

/** The first message is the same in every export, so repeating an import finds the chat. */
async function createFormerAddress({ author, sentAt }: OldMessage): Promise<string> {
  const start = new TextEncoder().encode(`${author?.address ?? ''}/${sentAt}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', start));
  return `${formerGroupPrefix}${hash.toHex()}`;
}
