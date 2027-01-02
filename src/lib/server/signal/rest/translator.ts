import { extname } from 'node:path';
import type { MessageNotice, Person } from '../../../shared/messages.ts';
import type { Contact, IncomingAttachment, IncomingEvent } from '../gateway.ts';
import { toAddress, toGroupAddress, type Directory } from './directory.ts';
import type {
  Address,
  Content,
  Edit,
  Mention,
  Payload,
  ReceiptMessage,
  SentMessage,
  SignalAttachment
} from './payload-schema.ts';

/** Where a message belongs, and who wrote it. */
interface Origin {
  readonly chat: Contact;
  readonly author: Person | undefined;
}

/** Signal puts this character where the name of a mentioned person belongs. */
const mentionMark = '\uFFFC';
/** Long messages arrive as a file too, but the service has already put them together. */
const longTextType = 'text/x-signal-plain';

/** More than Signal itself puts together. A limit, because each one takes a search. */
const maximumReceipts = 1000;

/** Turns what signal-cli reports into the events that the rest of the app understands. */
export class Translator {
  readonly #accountId: string;
  readonly #ownNumber: string;
  readonly #directory: Directory;

  constructor(accountId: string, ownNumber: string, directory: Directory) {
    this.#accountId = accountId;
    this.#ownNumber = ownNumber;
    this.#directory = directory;
  }

  async translate({ envelope, exception }: Payload): Promise<IncomingEvent[]> {
    if (!envelope) return [];
    const { sourceUuid: uuid, sourceNumber: number, sourceName, syncMessage } = envelope;
    if (syncMessage) return this.#fromOwnDevice(syncMessage);
    const address = { uuid, number };
    if (!toAddress(address)) return [];
    const person = await this.#directory.person(this.#accountId, address, sourceName);
    if (exception) return newIdentity(person, exception.type);
    const { dataMessage, editMessage, receiptMessage } = envelope;
    if (receiptMessage) return this.#toReceipt(receiptMessage, person);
    const content = dataMessage ?? editMessage?.dataMessage;
    if (!content) return [];
    const chat = await this.#findChat(content, person);
    const origin = { chat, author: this.#isUser(address) ? undefined : person };
    if (editMessage) return [await this.#toEdit(editMessage, origin)];
    return dataMessage ? this.#toEvents(dataMessage, origin) : [];
  }

  async #fromOwnDevice({
    sentMessage,
    readMessages,
    type
  }: NonNullable<NonNullable<Payload['envelope']>['syncMessage']>): Promise<IncomingEvent[]> {
    // The contacts or groups have changed.
    if (type) this.#directory.reload(this.#accountId);
    if (sentMessage) return this.#fromSentMessage(sentMessage);
    const groups = readMessages ? await this.#directory.groupAddresses(this.#accountId) : [];
    return (readMessages ?? []).flatMap(({ senderUuid, senderNumber, timestamp: sentAt }) => {
      const author = toAddress({ uuid: senderUuid, number: senderNumber });
      if (!author) return [];
      return { type: 'read', read: { author, sentAt, chatAddresses: [author, ...groups] } };
    });
  }

  async #toReceipt(
    { isDelivery, isRead, isViewed, when: at, timestamps }: ReceiptMessage,
    person: Person
  ): Promise<IncomingEvent[]> {
    const isReadNow = Boolean(isRead || isViewed);
    if (this.#isUser({ uuid: person.address }) || !(isDelivery || isReadNow)) return [];
    const groups = await this.#directory.groupAddresses(this.#accountId);
    const chatAddresses = [person.address, ...groups];
    const sentAts = timestamps.slice(0, maximumReceipts);
    return [
      { type: 'receipt', receipt: { person, isRead: isReadNow, at, sentAts, chatAddresses } }
    ];
  }

  async #fromSentMessage(sent: SentMessage): Promise<IncomingEvent[]> {
    const { destinationUuid: uuid, destinationNumber: number, editMessage, timestamp } = sent;
    const { groupInfo } = editMessage?.dataMessage ?? sent;
    // Without either of these it is a story, which this app does not show.
    if (!groupInfo && !toAddress({ uuid, number })) return [];
    const partner = await this.#directory.person(this.#accountId, { uuid, number });
    const origin = { chat: await this.#findChat({ groupInfo }, partner), author: undefined };
    if (editMessage) return [await this.#toEdit(editMessage, origin)];
    return timestamp ? this.#toEvents({ ...sent, timestamp }, origin) : [];
  }

  async #findChat(
    { groupInfo }: Pick<Content, 'groupInfo'>,
    { address, name }: Person
  ): Promise<Contact> {
    if (!groupInfo) return { kind: 'direct', address, title: name };
    const { groupId, groupName } = groupInfo;
    const group = toGroupAddress(groupId);
    const title = groupName || (await this.#directory.groupName(this.#accountId, group));
    return { kind: 'group', address: group, title };
  }

  async #toEvents(content: Content, { chat, author }: Origin): Promise<IncomingEvent[]> {
    const { reaction, remoteDelete, adminDelete, isExpirationUpdate, expiresInSeconds } = content;
    const chatAddress = chat.address;
    if (reaction) return [this.#toReaction(reaction, { chat, author })];
    if (remoteDelete) {
      const deletion = { chatAddress, author, sentAt: remoteDelete.targetTimestamp };
      return [{ type: 'deletion', deletion }];
    }
    if (adminDelete) return [await this.#toAdminDeletion(adminDelete, chatAddress)];
    if (isExpirationUpdate) {
      return [{ type: 'timer', timer: { chatAddress, expiresIn: expiresInSeconds || undefined } }];
    }
    return this.#toMessage(content, { chat, author });
  }

  #toReaction(
    { emoji, targetAuthorUuid, targetAuthorNumber, targetSentTimestamp, isRemove }: Reaction,
    { chat, author }: Origin
  ): IncomingEvent {
    const targetAuthor = { uuid: targetAuthorUuid, number: targetAuthorNumber };
    const target = { author: this.#authorOf(targetAuthor), sentAt: targetSentTimestamp };
    const isRemoved = isRemove === true;
    const reaction = { chatAddress: chat.address, author, target, emoji, isRemoved };
    return { type: 'reaction', reaction };
  }

  /** The service only passes these on when an administrator of the group sent them. */
  async #toAdminDeletion(
    { targetAuthorUuid, targetAuthorNumber, targetTimestamp }: AdminDelete,
    chatAddress: string
  ): Promise<IncomingEvent> {
    const author = await this.#findAuthor({ uuid: targetAuthorUuid, number: targetAuthorNumber });
    return { type: 'deletion', deletion: { chatAddress, author, sentAt: targetTimestamp } };
  }

  async #toEdit(
    { targetSentTimestamp, dataMessage }: Edit,
    { chat, author }: Origin
  ): Promise<IncomingEvent> {
    const target = { author: author?.address, sentAt: targetSentTimestamp };
    const text = await this.#fillMentions(dataMessage.message, dataMessage.mentions);
    const editedAt = dataMessage.timestamp;
    return { type: 'edit', edit: { chatAddress: chat.address, target, editedAt, text } };
  }

  async #toMessage(content: Content, origin: Origin): Promise<IncomingEvent[]> {
    const { timestamp: sentAt, message, mentions, expiresInSeconds, quote } = content;
    const notice = findNotice(content);
    const attachments = notice === 'view_once' ? [] : toAttachments(content.attachments);
    const text = content.pollCreate?.question ?? (await this.#fillMentions(message, mentions));
    // Many messages are only for the devices, such as a new profile picture.
    if (!text && !notice && attachments.length === 0) return [];
    const quoted = quote && { quote: await this.#toQuote(quote) };
    const expiresIn = expiresInSeconds || undefined;
    const received = { ...origin, sentAt, text, attachments, notice, expiresIn, ...quoted };
    return [{ type: 'message', message: received }];
  }

  async #toQuote({ id, authorUuid, authorNumber, text, mentions, attachments }: SignalQuote) {
    const author = await this.#findAuthor({ uuid: authorUuid, number: authorNumber });
    const files = attachments?.map((file) => file.filename || describeType(file.contentType));
    const words = await this.#fillMentions(text, mentions);
    return { author, sentAt: id, text: words || files?.join(', ') || '' };
  }

  /** Works from the end, so the earlier positions stay right. */
  async #fillMentions(
    text: string | null | undefined,
    mentions: readonly Mention[] | null | undefined
  ): Promise<string> {
    let filled = text ?? '';
    for (const mention of (mentions ?? []).toSorted((a, b) => b.start - a.start)) {
      const { start, length } = mention;
      if (!filled.startsWith(mentionMark, start)) continue;
      const { name } = await this.#directory.person(this.#accountId, mention);
      filled = `${filled.slice(0, start)}@${name}${filled.slice(start + length)}`;
    }
    return filled;
  }

  async #findAuthor(address: Address): Promise<Person | undefined> {
    if (this.#isUser(address)) return undefined;
    return this.#directory.person(this.#accountId, address);
  }

  #authorOf(address: Address): string | undefined {
    return this.#isUser(address) ? undefined : toAddress(address);
  }

  #isUser({ uuid, number }: Address): boolean {
    if (uuid) return uuid.toLowerCase() === this.#accountId;
    return Boolean(number) && number === this.#ownNumber;
  }
}

type Reaction = NonNullable<Content['reaction']>;
type AdminDelete = NonNullable<Content['adminDelete']>;
type SignalQuote = NonNullable<Content['quote']>;

/** Other failures concern single messages, which signal-cli asks the sender to repeat. */
function newIdentity(person: Person, type: string | null | undefined): IncomingEvent[] {
  return type === 'UntrustedIdentityException' ? [{ type: 'identity', person }] : [];
}

function findNotice(content: Content): MessageNotice | undefined {
  if (content.viewOnce) return 'view_once';
  if (content.sticker) return 'sticker';
  if (content.pollCreate) return 'poll';
  if (content.payment) return 'payment';
  return content.contacts?.length ? 'contact' : undefined;
}

function describeType(contentType: string | null | undefined): string {
  const [kind = ''] = contentType?.split('/') ?? [];
  return { image: 'Picture', video: 'Video', audio: 'Sound' }[kind] ?? 'File';
}

function toAttachments(files: Content['attachments']): IncomingAttachment[] {
  return (files ?? []).flatMap((file) => toAttachment(file) ?? []);
}

function toAttachment(file: SignalAttachment): IncomingAttachment | undefined {
  const { id, filename, contentType, size, isVoiceNote } = file;
  if (contentType === longTextType) return undefined;
  const kind = isVoiceNote ? 'Voice message' : describeType(contentType);
  const name = filename || `${kind}${extname(id ?? '')}`;
  const type = contentType ?? 'application/octet-stream';
  // A file that signal-cli could not fetch has no ID, and shows up as unavailable.
  return { id: id ?? '', name, contentType: type, size: size ?? 0 };
}

/** Files that came along but are not shown, such as pictures that may be seen only once. */
export function findUnusedFiles({ envelope }: Payload, events: readonly IncomingEvent[]): string[] {
  const { dataMessage, editMessage, syncMessage } = envelope ?? {};
  const sent = syncMessage?.sentMessage;
  const contents = [dataMessage, editMessage?.dataMessage, sent, sent?.editMessage?.dataMessage];
  const files = contents.flatMap((content) => content?.attachments ?? []);
  const used = events.flatMap((event) =>
    event.type === 'message' ? event.message.attachments : []
  );
  const isUsed = (id: string) => used.some((attachment) => attachment.id === id);
  return files.flatMap(({ id }) => (id && !isUsed(id) ? [id] : []));
}
