import { maximumFileSize } from '#lib/shared/attachment-format.ts';
import type { AttachmentContent } from '#lib/shared/messages.ts';
import { ApiError } from '../api.ts';
import { neutralise } from '../messages/safe-text.ts';
import type { ExportedAttachment } from './export-format.ts';
import type { ImportApi } from './import-api.ts';
import { describeType } from './old-message.ts';
import { encryptFile } from './seal.ts';
import type { SignalExport } from './signal-export.ts';

const maximumNameLength = 255;

function nameOf({ pointer, flag }: ExportedAttachment, file: File | undefined): string {
  if (pointer?.fileName) return neutralise(pointer.fileName).slice(-maximumNameLength);
  const kind = flag === 'VOICE_MESSAGE' ? 'Voice message' : describeType(pointer?.contentType);
  const [, extension] = file?.name.split('.') ?? [];
  return extension ? `${kind}.${extension}` : kind;
}

/** Encrypts the files of messages and brings them to the server. */
export class AttachmentImport {
  readonly #source: SignalExport;
  readonly #api: ImportApi;
  #isFull = false;
  /** Files that are not stored, for whatever reason. */
  missing = 0;

  constructor(source: SignalExport, api: ImportApi) {
    this.#source = source;
    this.#api = api;
  }

  /** A file that cannot be stored must not cost the user the message itself. */
  async import(attachment: ExportedAttachment): Promise<AttachmentContent> {
    const { pointer } = attachment;
    const file = pointer && this.#source.find(pointer);
    const contentType = pointer?.contentType ?? 'application/octet-stream';
    const size = file?.size ?? pointer?.locatorInfo?.size ?? 0;
    const result = file ? await this.#store(file) : ({ missing: 'not_exported' } as const);
    if (result.missing) this.missing += 1;
    return { name: nameOf(attachment, file), contentType, size, ...result };
  }

  async #store(file: File): Promise<Pick<AttachmentContent, 'stored' | 'missing'>> {
    if (file.size > maximumFileSize) return { missing: 'too_large' };
    if (this.#isFull) return { missing: 'storage_full' };
    const { encrypted, key } = await encryptFile(file);
    try {
      return { stored: { id: await this.#api.upload(encrypted), key } };
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // A proxy in front of the server can have a lower limit.
      if (error.code === 'too_large') return { missing: 'too_large' };
      if (error.code !== 'storage_full') throw error;
      this.#isFull = true;
      return { missing: 'storage_full' };
    }
  }
}
