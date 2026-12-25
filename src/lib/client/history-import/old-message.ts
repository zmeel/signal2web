import type { MessageNotice, Person } from '#lib/shared/messages.ts';
import type { AddressBook } from './address-book.ts';
import type {
  ExportedAttachment,
  ExportedFile,
  ExportedItem,
  ExportedQuote
} from './export-format.ts';

/** A message from an export, in the terms of this app. */
export interface OldMessage {
  /** Absent for messages the user sent. */
  readonly author?: Person;
  readonly sentAt: number;
  readonly text: string;
  /** Holds the whole text if that is very long. */
  readonly longText?: ExportedFile;
  readonly edit?: { readonly text: string; readonly editedAt: readonly number[] };
  readonly quote?: OldQuote;
  readonly attachments: readonly ExportedAttachment[];
  readonly notice?: MessageNotice;
  readonly isDeleted?: true;
  readonly reactions: readonly { readonly author?: Person; readonly emoji: string }[];
}

export interface OldQuote {
  readonly author?: Person;
  readonly sentAt: number;
  readonly text: string;
}

type Content = Pick<
  OldMessage,
  'text' | 'longText' | 'quote' | 'attachments' | 'notice' | 'isDeleted'
>;
type Attributed = { readonly author?: Person };

const nothing = { text: '', attachments: [] };

/** Undefined for people whom Signal no longer has an address for. */
function authorOf(people: AddressBook, id: string): Attributed | undefined {
  if (people.isSelf(id)) return {};
  const author = people.person(id);
  return author && { author };
}

export function describeType(contentType: string | undefined): string {
  const [kind = ''] = contentType?.split('/') ?? [];
  return { image: 'Picture', video: 'Video', audio: 'Sound' }[kind] ?? 'File';
}

function toQuote(quote: ExportedQuote, people: AddressBook): OldQuote | undefined {
  const by = authorOf(people, quote.authorId);
  if (!by) return undefined;
  const files = quote.attachments.map((file) => file.fileName || describeType(file.contentType));
  const words = quote.text && people.fillMentions(quote.text);
  return { ...by, sentAt: quote.targetSentTimestamp, text: words || files.join(', ') };
}

function toStandardContent(
  { text, longText, quote, attachments }: NonNullable<ExportedItem['standardMessage']>,
  people: AddressBook
): Content {
  const quoted = quote && toQuote(quote, people);
  return {
    text: text ? people.fillMentions(text) : '',
    attachments,
    ...(longText && { longText }),
    ...(quoted && { quote: quoted })
  };
}

/** Undefined for what is not a message, such as "Mira joined the group". */
function toContent(item: ExportedItem, people: AddressBook): Content | undefined {
  const { standardMessage, directStoryReplyMessage: reply, poll } = item;
  if (standardMessage) return toStandardContent(standardMessage, people);
  if (reply) {
    const words = reply.textReply?.text;
    return { ...nothing, text: words ? people.fillMentions(words) : reply.emoji };
  }
  if (poll) return { ...nothing, text: poll.question, notice: 'poll' };
  if (item.stickerMessage) return { ...nothing, notice: 'sticker' };
  if (item.viewOnceMessage) return { ...nothing, notice: 'view_once' };
  if (item.contactMessage) return { ...nothing, notice: 'contact' };
  if (item.paymentNotification) return { ...nothing, notice: 'payment' };
  const isDeleted = item.remoteDeletedMessage || item.adminDeletedMessage;
  return isDeleted && { ...nothing, isDeleted: true };
}

function isEmpty({ text, longText, attachments, notice, isDeleted }: Content): boolean {
  return !text && !longText && !notice && !isDeleted && attachments.length === 0;
}

function toReactions(item: ExportedItem, people: AddressBook): OldMessage['reactions'] {
  const kinds = [
    item.standardMessage,
    item.directStoryReplyMessage,
    item.poll,
    item.contactMessage,
    item.stickerMessage,
    item.viewOnceMessage
  ];
  return kinds
    .flatMap((kind) => kind?.reactions ?? [])
    .flatMap(({ emoji, authorId }) => {
      const by = authorOf(people, authorId);
      return by && emoji ? [{ ...by, emoji }] : [];
    });
}

/**
 * Signal exports the newest version of an edited message, with the earlier ones added.
 * Here it is the other way around, because the time of the first one identifies it.
 */
function toVersions(item: ExportedItem, latest: string, people: AddressBook) {
  const [first, ...later] = [...item.revisions, item].toSorted((a, b) => a.dateSent - b.dateSent);
  if (!first || later.length === 0) return { sentAt: item.dateSent, text: latest };
  const original = first.standardMessage?.text;
  return {
    sentAt: first.dateSent,
    text: original ? people.fillMentions(original) : '',
    edit: { text: latest, editedAt: later.map(({ dateSent }) => dateSent) }
  };
}

/** Undefined for everything that this app does not store as a message. */
export function toOldMessage(item: ExportedItem, people: AddressBook): OldMessage | undefined {
  const by = authorOf(people, item.authorId);
  const content = toContent(item, people);
  // Signal leaves disappearing messages out of its exports. If not, they stay out here.
  if (!by || !content || isEmpty(content) || !item.dateSent || item.expiresInMs) return undefined;
  const versions = toVersions(item, content.text, people);
  return { ...content, ...by, ...versions, reactions: toReactions(item, people) };
}
