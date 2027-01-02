/** The parts of a ZIP file that this needs, in the words of its specification. */
const endSignature = 0x06054b50;
const end64Signature = 0x06064b50;
const locator64Signature = 0x07064b50;
const entrySignature = 0x02014b50;
const localSignature = 0x04034b50;
const endSize = 22;
const locator64Size = 20;
const entrySize = 46;
const localSize = 30;
const longestComment = 0xffff;
/** Stands for a number that is somewhere else, because it does not fit in 32 bits. */
const elsewhere = 0xffffffff;
const isEncrypted = 1;
const [stored, deflated] = [0, 8];

export class ZipError extends Error {
  override readonly name = 'ZipError';
}

export interface ZipEntry {
  readonly name: string;
  readonly size: number;
  readonly compressedSize: number;
  readonly method: number;
  readonly flags: number;
  /** Where its own header starts. */
  readonly offset: number;
}

interface Directory {
  readonly offset: number;
  readonly size: number;
}

async function view(file: Blob, start: number, size: number): Promise<DataView<ArrayBuffer>> {
  const bytes = await file.slice(start, start + size).arrayBuffer();
  if (start < 0 || bytes.byteLength !== size) throw new ZipError('The file is incomplete');
  return new DataView(bytes);
}

function readLarge(data: DataView, position: number): number {
  return Number(data.getBigUint64(position, true));
}

/** The list of files is at the end, possibly followed by a comment. */
async function findDirectory(file: Blob): Promise<Directory> {
  const size = Math.min(file.size, endSize + longestComment);
  const start = file.size - size;
  const tail = await view(file, start, size);
  for (let position = size - endSize; position >= 0; position -= 1) {
    if (tail.getUint32(position, true) !== endSignature) continue;
    const directory = {
      size: tail.getUint32(position + 12, true),
      offset: tail.getUint32(position + 16, true)
    };
    const isLarge = directory.size === elsewhere || directory.offset === elsewhere;
    return isLarge ? findLargeDirectory(file, start + position) : directory;
  }
  throw new ZipError('This is not a ZIP file');
}

/** For a file of more than 4 GB. */
async function findLargeDirectory(file: Blob, end: number): Promise<Directory> {
  const locator = await view(file, end - locator64Size, locator64Size);
  if (locator.getUint32(0, true) !== locator64Signature) throw new ZipError('Unknown format');
  const record = await view(file, readLarge(locator, 8), 56);
  if (record.getUint32(0, true) !== end64Signature) throw new ZipError('Unknown format');
  return { size: readLarge(record, 40), offset: readLarge(record, 48) };
}

/** Replaces the numbers that did not fit. They come in this order, if they are needed. */
function completeEntry(entry: ZipEntry, extra: DataView): ZipEntry {
  let position = 0;
  while (position + 4 <= extra.byteLength && extra.getUint16(position, true) !== 1) {
    position += 4 + extra.getUint16(position + 2, true);
  }
  position += 4;
  const next = (value: number) => {
    if (value !== elsewhere) return value;
    if (position + 8 > extra.byteLength) throw new ZipError('A size is missing');
    position += 8;
    return readLarge(extra, position - 8);
  };
  const size = next(entry.size);
  const compressedSize = next(entry.compressedSize);
  return { ...entry, size, compressedSize, offset: next(entry.offset) };
}

function readEntry(data: DataView<ArrayBuffer>, start: number): { entry: ZipEntry; end: number } {
  if (start + entrySize > data.byteLength || data.getUint32(start, true) !== entrySignature) {
    throw new ZipError('The list of files is damaged');
  }
  const nameEnd = start + entrySize + data.getUint16(start + 28, true);
  const extraEnd = nameEnd + data.getUint16(start + 30, true);
  const end = extraEnd + data.getUint16(start + 32, true);
  if (end > data.byteLength) throw new ZipError('The list of files is damaged');
  const entry: ZipEntry = {
    name: new TextDecoder().decode(data.buffer.slice(start + entrySize, nameEnd)),
    flags: data.getUint16(start + 8, true),
    method: data.getUint16(start + 10, true),
    compressedSize: data.getUint32(start + 20, true),
    size: data.getUint32(start + 24, true),
    offset: data.getUint32(start + 42, true)
  };
  const extra = new DataView(data.buffer, nameEnd, extraEnd - nameEnd);
  return { entry: completeEntry(entry, extra), end };
}

/** Something small can be made to unpack into more than the memory can hold. */
function limitTo(size: number): TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>> {
  let total = 0;
  return new TransformStream({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > size) throw new ZipError('A file is larger than announced');
      controller.enqueue(chunk);
    }
  });
}

/**
 * Reads files from a ZIP file one at a time. The ZIP file itself stays on the disk, because
 * an export with years of pictures does not fit in the memory of a phone.
 */
export class ZipFile {
  readonly entries: readonly ZipEntry[];
  readonly #file: Blob;

  private constructor(file: Blob, entries: readonly ZipEntry[]) {
    this.#file = file;
    this.entries = entries;
  }

  static async open(file: Blob): Promise<ZipFile> {
    const directory = await findDirectory(file);
    const data = await view(file, directory.offset, directory.size);
    const entries: ZipEntry[] = [];
    for (let position = 0; position < data.byteLength;) {
      const { entry, end } = readEntry(data, position);
      entries.push(entry);
      position = end;
    }
    return new ZipFile(file, entries);
  }

  async read({ offset, size, compressedSize, method, flags }: ZipEntry): Promise<Blob> {
    if (flags & isEncrypted) throw new ZipError('The file has a password');
    const header = await view(this.#file, offset, localSize);
    if (header.getUint32(0, true) !== localSignature) throw new ZipError('A file is missing');
    const names = header.getUint16(26, true) + header.getUint16(28, true);
    const start = offset + localSize + names;
    const content = this.#file.slice(start, start + compressedSize);
    if (method === stored) return content;
    if (method !== deflated) throw new ZipError('Unknown compression');
    const unpacked = content.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(unpacked.pipeThrough(limitTo(size))).blob();
  }
}
