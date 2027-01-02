import { maximumFileSize } from '#lib/shared/attachment-format.ts';
import type { AttachmentContent, StoredFile } from '#lib/shared/messages.ts';
import type { WhatsAppChatDetails, WhatsAppMessage } from '#lib/shared/whatsapp.ts';
import { ApiError } from '../api.ts';
import { encryptFile, seal } from '../history-import/seal.ts';
import type { ChatExport } from './chat-export.ts';
import type { WrittenMessage } from './chat-text.ts';
import { typeOf } from './file-types.ts';
import { encryptMessages } from './stored-chat.ts';
import type { WhatsAppApi } from './whatsapp-api.ts';
import { ZipError } from './zip-file.ts';

/** What the user decided about one export. */
export interface ChosenExport {
  readonly source: ChatExport;
  readonly title: string;
  readonly ownName: string | null;
  /** The ID of the chat that it takes the place of. */
  readonly replaces: string | null;
}

export interface ImportTools {
  readonly publicKey: Uint8Array;
  readonly api: WhatsAppApi;
  /** Called after every message, so that the page can show how far it is. */
  readonly onprogress: (messages: number) => void;
}

type StoredResult = Pick<AttachmentContent, 'stored' | 'missing'>;

/** Encrypts one exported chat and brings it to the server. */
export class ChatImporter {
  readonly #chosen: ChosenExport;
  readonly #tools: ImportTools;
  /** The same file can be in several messages. */
  readonly #stored = new Map<string, StoredResult>();
  #isStopped = false;
  #isFull = false;

  constructor(chosen: ChosenExport, tools: ImportTools) {
    this.#chosen = chosen;
    this.#tools = tools;
  }

  stop(): void {
    this.#isStopped = true;
  }

  /** Files that are in the export, but could not be stored. */
  get missingFiles(): number {
    const problems = [...this.#stored.values()].map(({ missing }) => missing);
    return problems.filter((missing) => missing && missing !== 'not_exported').length;
  }

  /** Returns whether the chat was stored. Until the end, nothing changes for the user. */
  async run(): Promise<boolean> {
    const { api } = this.#tools;
    const chatId = await api.start();
    try {
      const isSaved = await this.#fill(chatId);
      if (!isSaved) await api.delete(chatId);
      return isSaved;
    } catch (error) {
      // If this fails as well, the server removes it after a few hours.
      await api.delete(chatId).catch(() => undefined);
      throw error;
    }
  }

  async #fill(chatId: string): Promise<boolean> {
    const messages: WhatsAppMessage[] = [];
    for (const written of this.#chosen.source.messages) {
      if (this.#isStopped) return false;
      messages.push(await this.#convert(chatId, written));
      this.#tools.onprogress(messages.length);
    }
    const { encrypted, key } = await encryptMessages(messages);
    const id = await this.#tools.api.upload(chatId, encrypted);
    if (this.#isStopped) return false;
    await this.#save(chatId, { id, key });
    return true;
  }

  async #save(chatId: string, content: StoredFile): Promise<void> {
    const { source, title, ownName, replaces } = this.#chosen;
    const details: WhatsAppChatDetails = {
      chatId,
      title,
      ownName,
      people: source.people,
      messages: source.messages.length,
      files: [...this.#stored.values()].filter(({ stored }) => stored).length,
      from: source.from,
      until: source.until,
      content
    };
    const sealed = await seal(details, this.#tools.publicKey);
    await this.#tools.api.save(chatId, { sealed, replaces });
  }

  async #convert(chatId: string, written: WrittenMessage): Promise<WhatsAppMessage> {
    const { fileName, author, ...message } = written;
    const attachment = fileName && (await this.#attach(chatId, fileName));
    return { ...message, ...(author && { author }), ...(attachment && { attachment }) };
  }

  async #attach(chatId: string, name: string): Promise<AttachmentContent> {
    const { source } = this.#chosen;
    const known = this.#stored.get(name) ?? (await this.#store(chatId, name));
    this.#stored.set(name, known);
    return { name, contentType: typeOf(name), size: source.sizeOf(name) ?? 0, ...known };
  }

  /** A file that cannot be stored must not cost the user the message itself. */
  async #store(chatId: string, name: string): Promise<StoredResult> {
    const size = this.#chosen.source.sizeOf(name);
    if (size === undefined) return { missing: 'not_exported' };
    if (size > maximumFileSize) return { missing: 'too_large' };
    if (this.#isFull) return { missing: 'storage_full' };
    const file = await this.#read(name);
    if (!file) return { missing: 'damaged' };
    const { encrypted, key } = await encryptFile(file);
    try {
      return { stored: { id: await this.#tools.api.upload(chatId, encrypted), key } };
    } catch (error) {
      return { missing: this.#explain(error) };
    }
  }

  async #read(name: string): Promise<Blob | undefined> {
    try {
      return await this.#chosen.source.read(name);
    } catch (error) {
      // Other files in the export can still be fine.
      if (error instanceof ZipError || error instanceof TypeError) return undefined;
      throw error;
    }
  }

  /** Only for a file that does not fit. Anything else ends the import. */
  #explain(error: unknown): 'too_large' | 'storage_full' {
    if (!(error instanceof ApiError)) throw error;
    // A proxy in front of the server can have a lower limit.
    if (error.code === 'too_large') return 'too_large';
    if (error.code !== 'storage_full') throw error;
    this.#isFull = true;
    return 'storage_full';
  }
}
