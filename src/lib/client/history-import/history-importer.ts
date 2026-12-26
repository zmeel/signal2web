import {
  maximumImportSize,
  maximumReactions,
  type MessageToImport
} from '#lib/shared/history-import.ts';
import type {
  ChatDetails,
  EditContent,
  MessageContent,
  ReactionContent
} from '#lib/shared/messages.ts';
import { AttachmentImport } from './attachment-import.ts';
import type { ExportedFile } from './export-format.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import type { ImportApi } from './import-api.ts';
import { MissingFiles, type KnownMessage } from './missing-files.ts';
import { toOldMessage, type OldMessage, type OldQuote } from './old-message.ts';
import type { ExportedChatSummary, Overview } from './overview.ts';
import type { ImportProgress } from './progress.svelte.ts';
import { limitText, sizeOf } from './request-size.ts';
import { createId, seal } from './seal.ts';
import type { SignalExport } from './signal-export.ts';

export interface ChosenChat extends ExportedChatSummary {
  readonly address: string;
}

/** A chosen chat, with the messages that still have to be sent to the server. */
interface OpenChat {
  readonly details: ChosenChat;
  chatId: string;
  waiting: OldMessage[];
}

type Reference = Pick<OldQuote, 'author' | 'sentAt'>;

const maximumQuoteLength = 2_000;

/** Seals the messages of an export for the user, and stores them on the server. */
export class HistoryImporter {
  #isStopped = false;

  readonly #source: SignalExport;
  readonly #overview: Overview;
  readonly #publicKey: Uint8Array;
  readonly #api: ImportApi;
  readonly #progress: ImportProgress;
  readonly #attachments: AttachmentImport;
  readonly #missingFiles: MissingFiles;
  readonly #chats: ReadonlyMap<string, OpenChat>;
  /** The IDs of messages by chat, author and time, for replies that refer to them. */
  readonly #ids = new Map<string, string>();

  constructor({ source, overview, chosen }: ImportPlan, { keyPair, api, progress }: ImportTools) {
    this.#source = source;
    this.#overview = overview;
    this.#publicKey = keyPair.publicKey;
    this.#api = api;
    this.#progress = progress;
    const attachments = new AttachmentImport(source, api);
    const isStopped = () => this.#isStopped;
    this.#attachments = attachments;
    this.#missingFiles = new MissingFiles({ source, attachments, api, keyPair, isStopped });
    const open = (details: ChosenChat) => ({ details, chatId: '', waiting: [] });
    this.#chats = new Map(chosen.map((chat) => [chat.key, open(chat)]));
  }

  /** What was stored stays. Importing the same export again continues from there. */
  stop(): void {
    this.#isStopped = true;
  }

  async run(): Promise<void> {
    for await (const { chatItem } of this.#source.frames()) {
      if (this.#isStopped) return;
      const chat = chatItem && this.#chats.get(chatItem.chatId);
      const message = chat && toOldMessage(chatItem, this.#overview.people);
      if (!message) continue;
      chat.waiting.push(message);
      if (chat.waiting.length >= maximumImportSize) await this.#flush(chat);
    }
    for (const chat of this.#chats.values()) {
      if (!this.#isStopped && chat.waiting.length > 0) await this.#flush(chat);
    }
  }

  async #flush(chat: OpenChat): Promise<void> {
    const messages = chat.waiting;
    chat.waiting = [];
    chat.chatId ||= await this.#createChat(chat.details);
    const { unknown, known } = await this.#compare(chat, messages);
    await this.#completeKnown(chat, known);
    let batch: MessageToImport[] = [];
    for (const message of unknown) {
      if (this.#isStopped) break;
      const sealed = await this.#sealMessage(chat, message);
      if (sizeOf([...batch, sealed]) > 1) batch = await this.#store(chat, batch);
      batch.push(sealed);
      this.#progress.done += 1;
    }
    await this.#store(chat, batch);
  }

  async #completeKnown(chat: OpenChat, known: readonly KnownMessage[]): Promise<void> {
    const { address } = chat.details;
    await this.#missingFiles.addTo({ chatId: chat.chatId, address }, known);
    this.#progress.done += known.length;
    this.#progress.addedFiles = this.#missingFiles.added;
    this.#progress.missingFiles = this.#attachments.missing;
  }

  async #createChat({ kind, title, address, isArchived }: ChosenChat): Promise<string> {
    const id = await createId();
    const details: ChatDetails = { chatId: id, kind, title, address };
    const sealed = await seal(details, this.#publicKey);
    return this.#api.createChat({ id, address, sealed, isArchived });
  }

  /** Gives every message an ID first, because replies refer to those. */
  async #compare(chat: OpenChat, messages: readonly OldMessage[]) {
    const { address } = chat.details;
    const references = messages.map(({ author, sentAt }) => {
      return { author: author?.address ?? null, sentAt };
    });
    const ids = await this.#api.findKnown(chat.chatId, { address, messages: references });
    for (const [index, message] of messages.entries()) {
      const id = ids[index] ?? (await createId());
      const times = [message.sentAt, ...(message.edit?.editedAt ?? [])];
      for (const sentAt of times) this.#ids.set(this.#keyOf(chat, { ...message, sentAt }), id);
    }
    const known = messages.flatMap((message, index) => {
      const id = ids[index];
      return id ? [{ id, message }] : [];
    });
    return { known, unknown: messages.filter((_, index) => !ids[index]) };
  }

  #keyOf({ chatId }: OpenChat, { author, sentAt }: Reference): string {
    return [chatId, author?.address, sentAt].join('/');
  }

  async #store({ chatId, details }: OpenChat, messages: MessageToImport[]): Promise<[]> {
    if (messages.length > 0) {
      this.#progress.added += await this.#api.store(chatId, { address: details.address, messages });
    }
    this.#progress.missingFiles = this.#attachments.missing;
    return [];
  }

  async #sealMessage(chat: OpenChat, message: OldMessage): Promise<MessageToImport> {
    const { author, sentAt } = message;
    const id = this.#ids.get(this.#keyOf(chat, message)) ?? (await createId());
    const content = await this.#toContent(chat, message, id);
    return {
      id,
      author: author?.address ?? null,
      sentAt,
      sealed: await seal(content, this.#publicKey),
      edit: await this.#sealEdit(message, id),
      reactions: await this.#sealReactions(message, id),
      files: content.attachments.flatMap(({ stored }) => stored?.id ?? [])
    };
  }

  async #toContent(chat: OpenChat, message: OldMessage, id: string): Promise<MessageContent> {
    const { author, text, longText, edit, quote, notice, isDeleted } = message;
    const attachments = [];
    // One by one, so the server can keep count of the available space.
    for (const one of message.attachments) attachments.push(await this.#attachments.import(one));
    return {
      chatId: chat.chatId,
      messageId: id,
      text: edit ? limitText(text) : await this.#readText(text, longText),
      attachments,
      ...(author && { author }),
      ...(quote && { quote: this.#toQuote(chat, quote) }),
      ...(notice && { notice }),
      ...(isDeleted && { isDeleted })
    };
  }

  #toQuote(chat: OpenChat, quote: OldQuote): NonNullable<MessageContent['quote']> {
    const messageId = this.#ids.get(this.#keyOf(chat, quote));
    const text = limitText(quote.text, maximumQuoteLength);
    return { ...quote, text, ...(messageId && { messageId }) };
  }

  /** Signal keeps a very long text in a file. */
  async #readText(text: string, longText: ExportedFile | undefined): Promise<string> {
    const file = longText && this.#source.find(longText);
    return limitText((await file?.text()) || text);
  }

  async #sealEdit({ edit, longText }: OldMessage, messageId: string) {
    if (!edit) return null;
    const content: EditContent = { messageId, text: await this.#readText(edit.text, longText) };
    return { sealed: await seal(content, this.#publicKey), editedAt: edit.editedAt };
  }

  #sealReactions({ reactions }: OldMessage, messageId: string) {
    const sealed = reactions.slice(0, maximumReactions).map(async ({ author, emoji }) => {
      const content: ReactionContent = { messageId, emoji, ...(author && { author }) };
      const reaction = await seal(content, this.#publicKey);
      return { author: author?.address ?? null, sealed: reaction };
    });
    return Promise.all(sealed);
  }
}

export interface ImportTools {
  /** Also opens stored messages, to see whether files are missing. */
  readonly keyPair: KeyPair;
  readonly api: ImportApi;
  readonly progress: ImportProgress;
}

export interface ImportPlan {
  readonly source: SignalExport;
  readonly overview: Overview;
  readonly chosen: readonly ChosenChat[];
}
