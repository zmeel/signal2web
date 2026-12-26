import {
  replacedStart,
  type CompletedMessage,
  type StoredSelection
} from '#lib/shared/history-import.ts';
import type { AttachmentContent, MessageContent, SealedMessage } from '#lib/shared/messages.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { openContent } from '../messages/open-sealed.ts';
import type { AttachmentImport } from './attachment-import.ts';
import type { ExportedAttachment } from './export-format.ts';
import type { ImportApi } from './import-api.ts';
import type { OldMessage } from './old-message.ts';
import { limitText, sizeOf } from './request-size.ts';
import { seal } from './seal.ts';
import type { SignalExport } from './signal-export.ts';

/** A message of the export that is stored already. */
export interface KnownMessage {
  readonly id: string;
  readonly message: OldMessage;
}

interface Tools {
  readonly source: SignalExport;
  readonly attachments: AttachmentImport;
  readonly api: ImportApi;
  readonly keyPair: KeyPair;
  readonly isStopped: () => boolean;
}

interface Place {
  readonly chatId: string;
  readonly address: string;
}

/**
 * Adds files to messages that were stored without them, such as after importing an export
 * without media. Everything else about those messages stays the way it is.
 */
export class MissingFiles {
  readonly #tools: Tools;
  /** How many files found their message. */
  added = 0;

  constructor(tools: Tools) {
    this.#tools = tools;
  }

  async addTo({ chatId, address }: Place, known: readonly KnownMessage[]): Promise<void> {
    const candidates = new Map(
      known.filter(({ message }) => this.#hasFiles(message)).map((one) => [one.id, one.message])
    );
    if (candidates.size === 0) return;
    const { api, isStopped } = this.#tools;
    const selection: StoredSelection = { address, ids: [...candidates.keys()] };
    let batch: CompletedMessage[] = [];
    for (const stored of await api.readStored(chatId, selection)) {
      const old = candidates.get(stored.id);
      if (isStopped()) break;
      const completed = old && (await this.#complete(stored, old));
      if (!completed) continue;
      if (sizeOf([...batch, completed]) > 1) batch = await this.#store({ chatId, address }, batch);
      batch.push(completed);
    }
    await this.#store({ chatId, address }, batch);
  }

  /** Without files in the export itself there is nothing to add, so nothing has to be read. */
  #hasFiles({ attachments, longText }: OldMessage): boolean {
    const { source } = this.#tools;
    const files = [...attachments.map(({ pointer }) => pointer), longText];
    return files.some((file) => file && source.find(file));
  }

  async #store({ chatId, address }: Place, messages: CompletedMessage[]): Promise<[]> {
    if (messages.length > 0) await this.#tools.api.complete(chatId, { address, messages });
    return [];
  }

  async #complete(stored: SealedMessage, old: OldMessage): Promise<CompletedMessage | undefined> {
    const content = await openContent(stored, this.#tools.keyPair);
    if (content.isDeleted) return undefined;
    const text = stored.edit ? content.text : await this.#readText(content, old);
    const attachments = await this.#addFiles(content.attachments, old.attachments);
    const added = attachments.filter((one) => !content.attachments.includes(one));
    if (added.length === 0 && text === content.text) return undefined;
    const files = added.flatMap((one) => one.stored?.id ?? []);
    this.added += files.length;
    const completed: MessageContent = { ...content, text, attachments };
    return {
      id: stored.id,
      replaces: stored.sealed.slice(0, replacedStart),
      sealed: await seal(completed, this.#tools.keyPair.publicKey),
      files
    };
  }

  /** Signal keeps a very long text in a file, so without media only the beginning is known. */
  async #readText({ text }: MessageContent, { longText }: OldMessage): Promise<string> {
    const file = longText && this.#tools.source.find(longText);
    const whole = file ? limitText(await file.text()) : text;
    return whole.startsWith(text) ? whole : text;
  }

  /** The export has the files of a message in the same order. */
  async #addFiles(
    current: readonly AttachmentContent[],
    exported: readonly ExportedAttachment[]
  ): Promise<readonly AttachmentContent[]> {
    if (current.length !== exported.length) return current;
    const result: AttachmentContent[] = [];
    for (const [index, one] of current.entries()) {
      const attachment = exported[index];
      const isAvailable = attachment?.pointer && this.#tools.source.find(attachment.pointer);
      const found =
        one.missing && isAvailable ? await this.#tools.attachments.import(attachment) : one;
      // Failing again for the same reason changes nothing.
      result.push(found.missing === one.missing ? one : found);
    }
    return result;
  }
}
