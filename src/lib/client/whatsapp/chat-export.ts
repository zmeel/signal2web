import { readChatText, type WrittenMessage } from './chat-text.ts';
import { ZipError, ZipFile, type ZipEntry } from './zip-file.ts';

export type ExportProblem = 'not_an_export' | 'damaged' | 'no_messages' | 'text_too_large';

export class ExportError extends Error {
  override readonly name = 'ExportError';
  readonly problem: ExportProblem;

  constructor(problem: ExportProblem) {
    super(problem);
    this.problem = problem;
  }
}

/** Many times more than WhatsApp puts in an export, and still fits in the memory of a phone. */
const maximumTextSize = 64 * 1024 * 1024;

/** Without the folder. The same letter with an accent can be written in two ways. */
function nameOf({ name }: ZipEntry): string {
  return (name.split('/').at(-1) ?? '').normalize('NFC');
}

/** An iPhone calls it "_chat.txt"; Android gives it the same name as the ZIP file. */
function findText(entries: readonly ZipEntry[]): ZipEntry | undefined {
  const texts = entries.filter((entry) => /\.txt$/i.test(nameOf(entry)));
  return (
    texts.find((entry) => nameOf(entry) === '_chat.txt') ??
    texts.find((entry) => /whatsapp/i.test(nameOf(entry))) ??
    (texts.length === 1 ? texts[0] : undefined)
  );
}

/** From "WhatsApp Chat - Nora.zip", in any language, and also when it was downloaded twice. */
export function guessTitle(fileName: string): string {
  const name = fileName.normalize('NFC').replace(/\.(zip|txt)$/i, '');
  const ending = /\s*(\(\d+\)|-\d+)$/;
  const start = /^(whatsapp[ -]?chat|chat[ -]whatsapp)\s*(-|–|with|met|mit|avec|con)?\s+/i;
  const title = name.replace(ending, '').replace(start, '').trim();
  return title === '' || /^_?chat$/i.test(title) ? '' : title;
}

/** One chat that somebody exported from WhatsApp, which stays where it is. */
export class ChatExport {
  readonly title: string;
  /** In the order of the chat. */
  readonly messages: readonly WrittenMessage[];
  readonly #zip: ZipFile | undefined;
  readonly #entries: ReadonlyMap<string, ZipEntry>;

  private constructor(
    title: string,
    messages: readonly WrittenMessage[],
    zip: ZipFile | undefined,
    entries: ReadonlyMap<string, ZipEntry>
  ) {
    this.title = title;
    this.messages = messages;
    this.#zip = zip;
    this.#entries = entries;
  }

  static async open(file: File): Promise<ChatExport> {
    try {
      if (/\.txt$/i.test(file.name)) return await ChatExport.#read(file, file);
      const zip = await ZipFile.open(file);
      const text = findText(zip.entries);
      if (!text) throw new ExportError('not_an_export');
      if (text.size > maximumTextSize) throw new ExportError('text_too_large');
      return await ChatExport.#read(file, await zip.read(text), zip);
    } catch (error) {
      // The browser has its own errors for compressed content that is damaged.
      if (error instanceof ZipError || error instanceof TypeError) {
        throw new ExportError(
          file.size > 0 && /\.zip$/i.test(file.name) ? 'damaged' : 'not_an_export'
        );
      }
      throw error;
    }
  }

  static async #read(file: File, content: Blob, zip?: ZipFile): Promise<ChatExport> {
    if (content.size > maximumTextSize) throw new ExportError('text_too_large');
    const entries = new Map(zip?.entries.map((entry) => [nameOf(entry), entry]));
    const isInExport = (name: string) => entries.has(name.normalize('NFC'));
    const messages = readChatText(await content.text(), isInExport);
    if (messages.length === 0) throw new ExportError('no_messages');
    return new ChatExport(guessTitle(file.name), messages, zip, entries);
  }

  /** Everybody who wrote something, in the order in which they first did. */
  get people(): string[] {
    return [...new Set(this.messages.flatMap(({ author }) => author ?? []))];
  }

  /** How many files the export really contains. */
  get files(): number {
    const names = this.messages.flatMap(({ fileName }) => fileName ?? []);
    return new Set(names.filter((name) => this.sizeOf(name) !== undefined)).size;
  }

  get from(): number {
    return this.messages.reduce((first, { sentAt }) => Math.min(first, sentAt), Infinity);
  }

  get until(): number {
    return this.messages.reduce((last, { sentAt }) => Math.max(last, sentAt), 0);
  }

  sizeOf(fileName: string): number | undefined {
    return this.#entries.get(fileName.normalize('NFC'))?.size;
  }

  /** Returns nothing for a file that is not in the export, or that cannot be read. */
  async read(fileName: string): Promise<Blob | undefined> {
    const entry = this.#entries.get(fileName.normalize('NFC'));
    return entry && this.#zip?.read(entry);
  }
}
